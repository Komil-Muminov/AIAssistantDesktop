use flate2::{write::GzEncoder, Compression};
use std::io::{Cursor, Read};
use std::path::{Path, PathBuf};
use tauri::{ipc::Response, AppHandle, Manager};

const MODEL_URL: &str = "https://alphacephei.com/vosk/models/vosk-model-small-ru-0.22.zip";
const MODEL_FILE: &str = "wake-model-ru.tar.gz";
const TAR_ROOT: &str = "model";

fn model_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(MODEL_FILE))
}

async fn download(url: &str) -> Result<Vec<u8>, String> {
    let resp = reqwest::get(url)
        .await
        .map_err(|e| format!("не скачать модель: {e}"))?
        .error_for_status()
        .map_err(|e| format!("не скачать модель: {e}"))?;
    Ok(resp.bytes().await.map_err(|e| e.to_string())?.to_vec())
}

fn strip_root(name: &str) -> Option<String> {
    let rest = name.split_once('/')?.1;
    (!rest.is_empty()).then(|| format!("{TAR_ROOT}/{rest}"))
}

fn zip_to_targz(zip_bytes: &[u8], out: &Path) -> Result<(), String> {
    let mut archive = zip::ZipArchive::new(Cursor::new(zip_bytes)).map_err(|e| e.to_string())?;
    let file = std::fs::File::create(out).map_err(|e| e.to_string())?;
    let mut tar = tar::Builder::new(GzEncoder::new(file, Compression::fast()));
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        let raw_name = entry.name().map_err(|e| e.to_string())?.to_string();
        let Some(name) = strip_root(&raw_name).filter(|_| entry.is_file()) else { continue };
        let mut data = Vec::with_capacity(entry.size() as usize);
        entry.read_to_end(&mut data).map_err(|e| e.to_string())?;
        let mut header = tar::Header::new_gnu();
        header.set_size(data.len() as u64);
        header.set_mode(0o644);
        header.set_cksum();
        tar.append_data(&mut header, name, data.as_slice()).map_err(|e| e.to_string())?;
    }
    tar.into_inner()
        .and_then(|gz| gz.finish())
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn load_wake_model(app: AppHandle) -> Result<Response, String> {
    let path = model_path(&app)?;
    if !path.exists() {
        let zip_bytes = download(MODEL_URL).await?;
        let tmp = path.with_extension("part");
        let tmp2 = tmp.clone();
        tauri::async_runtime::spawn_blocking(move || zip_to_targz(&zip_bytes, &tmp2))
            .await
            .map_err(|e| e.to_string())??;
        std::fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
    }
    let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
    Ok(Response::new(bytes))
}
