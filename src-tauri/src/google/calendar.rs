use chrono::{Duration, Local, NaiveDateTime, TimeZone};
use reqwest::Method;
use serde_json::{json, Value};
use tauri::AppHandle;

use super::api;

const BASE: &str = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const LOCAL_FORMATS: [&str; 2] = ["%Y-%m-%dT%H:%M", "%Y-%m-%d %H:%M"];

fn to_rfc3339(local: &str) -> Result<String, String> {
    let parsed = LOCAL_FORMATS
        .iter()
        .find_map(|f| NaiveDateTime::parse_from_str(local.trim(), f).ok())
        .ok_or_else(|| format!("время «{local}» нужно в формате ГГГГ-ММ-ДДTЧЧ:ММ"))?;
    Local
        .from_local_datetime(&parsed)
        .single()
        .map(|t| t.to_rfc3339())
        .ok_or_else(|| "не удалось понять время".into())
}

pub async fn events(app: &AppHandle, args: &Value) -> Result<Value, String> {
    let days = args["days"].as_i64().unwrap_or(1).clamp(1, 31);
    let start = match args["from"].as_str() {
        Some(s) => to_rfc3339(s)?,
        None => Local::now().date_naive().and_hms_opt(0, 0, 0).and_then(|d| Local.from_local_datetime(&d).single()).map(|d| d.to_rfc3339()).unwrap_or_default(),
    };
    let end = chrono::DateTime::parse_from_rfc3339(&start).map_err(|e| e.to_string())? + Duration::days(days);
    let mut url = reqwest::Url::parse(BASE).map_err(|e| e.to_string())?;
    url.query_pairs_mut()
        .append_pair("timeMin", &start)
        .append_pair("timeMax", &end.to_rfc3339())
        .append_pair("singleEvents", "true")
        .append_pair("orderBy", "startTime")
        .append_pair("maxResults", "50");
    let list = api(app, Method::GET, url.as_str(), None).await?;
    let items: Vec<Value> = list["items"]
        .as_array()
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .map(|e| json!({
            "id": e["id"], "title": e["summary"], "start": e["start"]["dateTime"].as_str().or(e["start"]["date"].as_str()),
            "end": e["end"]["dateTime"].as_str().or(e["end"]["date"].as_str()), "location": e["location"],
        }))
        .collect();
    Ok(json!({ "from": start, "days": days, "events": items }))
}

pub async fn create(app: &AppHandle, args: &Value) -> Result<Value, String> {
    let title = args["title"].as_str().ok_or("нужно название события")?;
    let start = to_rfc3339(args["start"].as_str().ok_or("нужно время начала")?)?;
    let end = match args["end"].as_str() {
        Some(e) => to_rfc3339(e)?,
        None => (chrono::DateTime::parse_from_rfc3339(&start).map_err(|e| e.to_string())? + Duration::hours(1)).to_rfc3339(),
    };
    let body = json!({
        "summary": title, "description": args["description"].as_str().unwrap_or_default(),
        "location": args["location"].as_str().unwrap_or_default(),
        "start": { "dateTime": start }, "end": { "dateTime": end },
    });
    let r = api(app, Method::POST, BASE, Some(body)).await?;
    Ok(json!({ "created": true, "id": r["id"], "link": r["htmlLink"], "start": start, "end": end }))
}
