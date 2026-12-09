// FRS Mods desktop entry point; the app itself is in lib.rs (shared with the Android build)
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    frs_mods_lib::run();
}
