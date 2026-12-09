package org.team10989.frsmods

import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }

  // Wrap the generated web client so the game's files can come from the offline copy. The generated code installs its own client after this hook
  // runs, so keep checking for a few seconds and wrap whatever is installed; one reload makes the page's first requests go through the wrapper.
  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    val h = Handler(Looper.getMainLooper())
    var tries = 0
    val check = object : Runnable {
      override fun run() {
        val cur = webView.webViewClient
        if (cur != null && cur !is OfflineClient && cur.javaClass.simpleName == "RustWebViewClient") {
          webView.webViewClient = OfflineClient(cur, applicationContext)
          android.util.Log.i("FRSMods", "wrapped client, reloading")
          webView.reload()
          return
        }
        if (++tries < 40) h.postDelayed(this, 250)
      }
    }
    h.post(check)
  }
}
