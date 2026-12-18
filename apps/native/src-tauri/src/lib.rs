fn build_app<R: tauri::Runtime>(builder: tauri::Builder<R>) -> tauri::Result<tauri::App<R>> {
    builder.build(tauri::generate_context!())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    build_app(tauri::Builder::default())
        .expect("Failed to run Asset Agent")
        .run(|_, _| {});
}

#[cfg(test)]
mod tests {
    use super::build_app;
    use tauri::{Manager, WebviewWindowBuilder};

    #[test]
    fn creates_main_window_from_app_config() {
        let app = build_app(tauri::test::mock_builder()).expect("Failed to build test application");
        let config = app
            .config()
            .app
            .windows
            .iter()
            .find(|window| window.label == "main")
            .expect("Missing main window configuration");

        WebviewWindowBuilder::from_config(app.handle(), config)
            .expect("Invalid main window configuration")
            .build()
            .expect("Failed to create mock main window");

        assert!(app.get_webview_window("main").is_some());
    }
}
