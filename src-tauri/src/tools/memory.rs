use serde_json::{json, Value};
use tauri::AppHandle;

use super::paths::arg_str;
use super::ToolResult;
use crate::store::{self, MEMORY};

const MAX_FACTS: usize = 200;

pub fn remember(app: &AppHandle, args: &Value) -> ToolResult {
    let fact = arg_str(args, "fact")?.to_string();
    let mut facts = store::read_list(app, MEMORY);
    if facts.iter().any(|f| f.as_str() == Some(fact.as_str())) {
        return Ok(json!({ "already_known": fact }));
    }
    facts.push(json!(fact));
    let skip = facts.len().saturating_sub(MAX_FACTS);
    let facts: Vec<Value> = facts.into_iter().skip(skip).collect();
    store::write(app, MEMORY, &json!(facts))?;
    Ok(json!({ "remembered": fact, "total": facts.len() }))
}

pub fn forget(app: &AppHandle, args: &Value) -> ToolResult {
    let query = arg_str(args, "query")?.to_lowercase();
    let (removed, kept): (Vec<Value>, Vec<Value>) = store::read_list(app, MEMORY)
        .into_iter()
        .partition(|f| f.as_str().is_some_and(|s| s.to_lowercase().contains(&query)));
    store::write(app, MEMORY, &json!(kept))?;
    Ok(json!({ "forgotten": removed, "left": kept.len() }))
}
