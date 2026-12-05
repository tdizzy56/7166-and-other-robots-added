package org.team10989.frsmods

// Offline-first for the Android app: while online, the game's files are copied into the app's private storage in the background (a second download by
// this app; the page is not touched). With no connection, requests to the game's address are answered from that copy so single-player still runs.
// The copy is the user's own cache of the game: it is never part of the app or its releases. Wraps the generated client and forwards everything else.
import android.content.Context
import android.graphics.Bitmap
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors

class OfflineClient(private val inner: WebViewClient, private val context: Context) : WebViewClient() {
    private val origin = "https://rebuilt.frsim.com"
    private val dir = File(context.filesDir, "game-cache").apply { mkdirs() }
    private val pool = Executors.newFixedThreadPool(3)
    init { android.util.Log.i("FRSMods", "offline client attached") }
    private var nSeen = 0
    private val queued = java.util.Collections.synchronizedSet(HashSet<String>())

    private fun online(): Boolean {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val c = cm.getNetworkCapabilities(cm.activeNetwork) ?: return false
        return c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)   // not VALIDATED: that flag lags behind and is false on some networks that work
    }

    private fun stem(url: String): File {
        val h = MessageDigest.getInstance("SHA-1").digest(url.toByteArray()).joinToString("") { "%02x".format(it) }
        return File(dir, h)
    }

    private fun wanted(path: String) = !(path.startsWith("/api/") || path.startsWith("/_next/data/") || path.startsWith("/cdn-cgi/") || path == "/geo")

    private fun fill(url: String) {
        val st = stem(url)
        if (url.contains("/_next/static/") && File(st.path + ".bin").exists()) return   // content-hashed files never change
        if (!queued.add(url)) return
        pool.execute {
            try {
                val c = URL(url).openConnection() as HttpURLConnection
                c.connectTimeout = 8000; c.readTimeout = 20000
                if (c.responseCode == 200) {
                    val type = c.contentType ?: "application/octet-stream"
                    val tmp = File(st.path + ".tmp")
                    c.inputStream.use { i -> tmp.outputStream().use { o -> i.copyTo(o) } }
                    File(st.path + ".type").writeText(type)
                    tmp.renameTo(File(st.path + ".bin"))
                }
                c.disconnect()
            } catch (e: Exception) { android.util.Log.w("FRSMods", "fill failed " + url + " " + e) } finally { queued.remove(url) }
        }
    }

    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
        // the generated client goes first: it records the page so the mods script is injected, and answers its own protocols; for the game it returns null
        val first = inner.shouldInterceptRequest(view, request)
        if (first != null) return first
        val raw = request.url.toString()
        if (nSeen++ < 5) android.util.Log.i("FRSMods", "request " + raw + " online=" + online())
        if (request.method == "GET" && raw.startsWith(origin)) {
            val path = request.url.path ?: "/"
            if (wanted(path)) {
                val url = if (path == "/version") "$origin/version" else raw
                if (online()) {
                    fill(url)
                } else {
                    val st = stem(url)
                    val bin = File(st.path + ".bin")
                    if (bin.exists()) {
                        val type = try { File(st.path + ".type").readText() } catch (e: Exception) { "application/octet-stream" }
                        val mime = type.substringBefore(';').trim()
                        val enc = Regex("charset=([^;]+)").find(type)?.groupValues?.get(1)
                        return WebResourceResponse(mime, enc, 200, "OK", mapOf("Access-Control-Allow-Origin" to "*", "Cache-Control" to "no-store"), bin.inputStream())
                    }
                }
            }
        }
        return null
    }

    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean = inner.shouldOverrideUrlLoading(view, request)
    override fun onPageStarted(view: WebView, url: String, favicon: Bitmap?) = inner.onPageStarted(view, url, favicon)
    override fun onPageFinished(view: WebView, url: String) = inner.onPageFinished(view, url)
    override fun doUpdateVisitedHistory(view: WebView, url: String, isReload: Boolean) = inner.doUpdateVisitedHistory(view, url, isReload)
    override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) = inner.onReceivedError(view, request, error)
}
