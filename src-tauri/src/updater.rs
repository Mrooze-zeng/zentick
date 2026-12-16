use std::path::PathBuf;
use std::time::Duration;

use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::Value;

const GITHUB_LATEST_RELEASE_URL: &str =
    "https://api.github.com/repos/Mrooze-zeng/zentick/releases/latest";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub has_update: bool,
    pub platform: String,
    pub current_version: String,
    pub latest_version: String,
    pub release_name: String,
    pub release_notes: String,
    pub html_url: String,
    pub download_url: Option<String>,
    pub asset_name: Option<String>,
    pub published_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgress {
    pub downloaded: u64,
    pub total: u64,
    pub percent: u8,
    pub stage: String,
}

fn parse_semver(v: &str) -> (u64, u64, u64) {
    let clean = v.trim().trim_start_matches('v').trim_start_matches('V');
    let main = clean.split('-').next().unwrap_or(clean);
    let mut parts = main.split('.').map(|p| p.parse::<u64>().unwrap_or(0));
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

pub fn is_newer_version(latest: &str, current: &str) -> bool {
    parse_semver(latest) > parse_semver(current)
}

pub async fn fetch_latest_release() -> Result<UpdateInfo, String> {
    let current_version = env!("CARGO_PKG_VERSION").to_string();
    let client = Client::builder()
        .timeout(Duration::from_secs(8))
        .user_agent(format!("ZenTick/{}", current_version))
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get(GITHUB_LATEST_RELEASE_URL)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("检查更新失败: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("GitHub API 返回状态 {}", resp.status()));
    }

    let json: Value = resp.json().await.map_err(|e| e.to_string())?;
    let tag = json
        .get("tag_name")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let latest_version = tag.trim_start_matches('v').trim_start_matches('V').to_string();
    let release_name = json
        .get("name")
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .unwrap_or(&tag)
        .to_string();
    let release_notes = json
        .get("body")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let html_url = json
        .get("html_url")
        .and_then(Value::as_str)
        .unwrap_or("https://github.com/Mrooze-zeng/zentick/releases/latest")
        .to_string();
    let published_at = json
        .get("published_at")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();

    let (download_url, asset_name) = pick_platform_asset(&json);
    let platform = current_platform_name().to_string();
    // Only notify an update if this release actually provides a matching binary for the current OS
    let has_update = !latest_version.is_empty()
        && is_newer_version(&latest_version, &current_version)
        && download_url.is_some();

    Ok(UpdateInfo {
        has_update,
        platform,
        current_version,
        latest_version,
        release_name,
        release_notes,
        html_url,
        download_url,
        asset_name,
        published_at,
    })
}

fn current_platform_name() -> &'static str {
    #[cfg(target_os = "windows")]
    {
        return "windows";
    }
    #[cfg(target_os = "android")]
    {
        return "android";
    }
    #[cfg(target_os = "ios")]
    {
        return "ios";
    }
    #[cfg(target_os = "macos")]
    {
        return "macos";
    }
    #[cfg(not(any(
        target_os = "windows",
        target_os = "android",
        target_os = "ios",
        target_os = "macos"
    )))]
    {
        "linux"
    }
}

fn pick_platform_asset(release_json: &Value) -> (Option<String>, Option<String>) {
    let Some(assets) = release_json.get("assets").and_then(Value::as_array) else {
        return (None, None);
    };

    let find_matching = |predicate: &dyn Fn(&str) -> bool| -> Option<(String, String)> {
        for a in assets {
            let name = a.get("name").and_then(Value::as_str).unwrap_or("");
            let url = a.get("browser_download_url").and_then(Value::as_str).unwrap_or("");
            if !name.is_empty() && !url.is_empty() && predicate(&name.to_lowercase()) {
                return Some((url.to_string(), name.to_string()));
            }
        }
        None
    };

    #[cfg(target_os = "windows")]
    {
        if let Some((u, n)) = find_matching(&|n| n.contains("setup") && n.ends_with(".exe")) {
            return (Some(u), Some(n));
        }
        if let Some((u, n)) = find_matching(&|n| n.ends_with(".exe")) {
            return (Some(u), Some(n));
        }
    }

    #[cfg(target_os = "android")]
    {
        if let Some((u, n)) = find_matching(&|n| n.ends_with(".apk")) {
            return (Some(u), Some(n));
        }
    }

    #[cfg(target_os = "ios")]
    {
        if let Some((u, n)) = find_matching(&|n| n.ends_with(".ipa")) {
            return (Some(u), Some(n));
        }
    }

    #[cfg(target_os = "macos")]
    {
        if let Some((u, n)) = find_matching(&|n| n.contains("universal") && n.ends_with(".dmg")) {
            return (Some(u), Some(n));
        }
        if let Some((u, n)) = find_matching(&|n| n.ends_with(".dmg")) {
            return (Some(u), Some(n));
        }
    }

    let _ = find_matching;
    (None, None)
}

pub async fn download_asset_to_temp<F>(
    download_url: &str,
    asset_name: &str,
    mut on_progress: F,
) -> Result<PathBuf, String>
where
    F: FnMut(UpdateProgress),
{
    let client = Client::builder()
        .timeout(Duration::from_secs(180))
        .user_agent("ZenTick-Updater")
        .build()
        .map_err(|e| e.to_string())?;

    let mut resp = client
        .get(download_url)
        .send()
        .await
        .map_err(|e| format!("下载更新失败: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("下载返回 HTTP {}", resp.status()));
    }

    let total = resp.content_length().unwrap_or(0);
    let safe_name: String = asset_name
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
        .collect();
    let dest = std::env::temp_dir().join(if safe_name.is_empty() {
        "ZenTick-Update.exe".to_string()
    } else {
        safe_name
    });

    let mut file = tokio::fs::File::create(&dest)
        .await
        .map_err(|e| format!("无法创建临时文件: {}", e))?;

    let mut downloaded: u64 = 0;
    let mut last_pct: u8 = 255;

    use tokio::io::AsyncWriteExt;
    while let Some(chunk) = resp.chunk().await.map_err(|e| e.to_string())? {
        file.write_all(&chunk).await.map_err(|e| e.to_string())?;
        downloaded += chunk.len() as u64;
        let pct = if total > 0 {
            ((downloaded as f64 / total as f64) * 100.0).min(100.0) as u8
        } else {
            0
        };
        if pct != last_pct {
            last_pct = pct;
            on_progress(UpdateProgress {
                downloaded,
                total,
                percent: pct,
                stage: "downloading".into(),
            });
        }
    }

    file.flush().await.map_err(|e| e.to_string())?;
    on_progress(UpdateProgress {
        downloaded,
        total: total.max(downloaded),
        percent: 100,
        stage: "launching".into(),
    });

    Ok(dest)
}

pub fn open_url_in_browser(url: &str) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", url])
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(());
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(url)
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(());
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(url)
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(());
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = url;
        Ok(())
    }
}
