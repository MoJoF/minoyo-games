//! Ошибки сервера: код для программ, понятный текст и HTTP-статус.

use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde_json::{json, Value};
use yopix_core::Failure;
use yopix_files::FileError;

/// Почему запрос не выполнен.
#[derive(Debug)]
pub struct Problem {
    pub status: StatusCode,
    pub code: &'static str,
    pub message: String,
    /// Номер команды в пакете, на которой он остановился.
    pub command: Option<usize>,
    /// Нынешняя версия документа, если дело в ней.
    pub revision: Option<u64>,
}

impl Problem {
    pub fn new(status: StatusCode, code: &'static str, message: impl Into<String>) -> Self {
        Problem { status, code, message: message.into(), command: None, revision: None }
    }

    /// Запрос составлен неправильно.
    pub fn bad(code: &'static str, message: impl Into<String>) -> Self {
        Problem::new(StatusCode::BAD_REQUEST, code, message)
    }

    pub fn no_project() -> Self {
        Problem::new(StatusCode::NOT_FOUND, "unknown_project", "Такого рисунка на сервере нет")
    }

    pub fn no_link() -> Self {
        Problem::new(StatusCode::NOT_FOUND, "unknown_link", "Ссылка не существует или устарела. Попросите новую")
    }

    /// Диск подвёл. Подробность уходит в журнал: в ней пути сервера.
    pub fn storage(error: impl std::fmt::Display) -> Self {
        tracing::error!("хранилище: {error}");
        Problem::new(StatusCode::INSUFFICIENT_STORAGE, "storage", "Сервер не смог записать рисунок. Изменение не принято")
    }

    pub fn to_json(&self) -> Value {
        json!({ "error": { "code": self.code, "message": self.message, "command": self.command, "revision": self.revision } })
    }
}

impl From<Failure> for Problem {
    fn from(failure: Failure) -> Self {
        let mut problem = Problem::from(failure.error);
        problem.command = failure.command;
        problem
    }
}

impl From<yopix_core::Error> for Problem {
    fn from(error: yopix_core::Error) -> Self {
        let (status, revision) = match error {
            yopix_core::Error::Conflict { actual, .. } => (StatusCode::CONFLICT, Some(actual)),
            _ => (StatusCode::UNPROCESSABLE_ENTITY, None),
        };
        Problem { revision, ..Problem::new(status, error.code(), error.to_string()) }
    }
}

impl From<FileError> for Problem {
    fn from(error: FileError) -> Self {
        match error {
            FileError::Core(error) => error.into(),
            other => Problem::new(StatusCode::UNPROCESSABLE_ENTITY, other.code(), other.to_string()),
        }
    }
}

impl IntoResponse for Problem {
    fn into_response(self) -> Response {
        (self.status, Json(self.to_json())).into_response()
    }
}
