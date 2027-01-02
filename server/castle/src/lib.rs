//! Локальная точка входа Castle. В обычной сборке тестовые маршруты отсутствуют.
pub mod clock;
#[cfg(feature = "test-room")]
mod lab;
mod network;
mod terrain;
mod world;

use axum::{routing::get, Router};

/// Подготавливает сервер. Тестовая сборка не стартует без двух независимых ключей.
pub fn router() -> std::io::Result<Router> {
    let app = network::router().route("/health", get(|| async { "ok" }));
    #[cfg(feature = "test-room")]
    let app = app.merge(lab::from_env()?);
    Ok(app)
}

#[cfg(all(test, not(feature = "test-room")))]
mod tests {
    use axum::{body::Body, http::Request};
    use tower::ServiceExt;

    #[tokio::test]
    async fn release_has_no_lab_even_with_credentials() {
        for (method, path) in [
            ("GET", "/lab/a"),
            ("GET", "/lab/a/ws"),
            ("POST", "/lab/a/control?debug=1"),
        ] {
            let req = Request::builder()
                .method(method)
                .uri(path)
                .header("authorization", "Bearer fake")
                .body(Body::empty())
                .unwrap();
            assert_eq!(
                super::router()
                    .unwrap()
                    .oneshot(req)
                    .await
                    .unwrap()
                    .status(),
                404
            );
        }
    }
}
