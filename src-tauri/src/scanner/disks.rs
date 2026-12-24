use std::collections::HashSet;
use sysinfo::Disks;

use crate::models::DiskInfo;
use crate::security::hard_block::is_virtual_filesystem;

/// Sistemdeki gerçek disk bölümlerini (sanal dosya sistemleri hariç) kapasite ve
/// doluluk oranlarıyla birlikte listeler.
pub fn list_real_disks() -> Vec<DiskInfo> {
    let disks = Disks::new_with_refreshed_list();
    let mut seen_mounts = HashSet::new();
    let mut results = Vec::new();

    for disk in disks.list() {
        let total_bytes = disk.total_space();
        if total_bytes == 0 {
            continue;
        }

        let mount_point = disk.mount_point().to_string_lossy().to_string();
        let file_system = disk.file_system().to_string_lossy().to_string();

        if is_virtual_filesystem(&file_system, &mount_point) {
            continue;
        }
        if !seen_mounts.insert(mount_point.clone()) {
            continue;
        }

        let available_bytes = disk.available_space();
        let used_bytes = total_bytes.saturating_sub(available_bytes);
        let usage_percent = ((used_bytes as f64 / total_bytes as f64) * 100.0) as f32;

        let raw_name = disk.name().to_string_lossy().trim().to_string();
        let name = if raw_name.is_empty() {
            mount_point.clone()
        } else {
            raw_name
        };

        results.push(DiskInfo {
            name,
            mount_point,
            file_system,
            total_bytes,
            available_bytes,
            used_bytes,
            usage_percent: (usage_percent * 10.0).round() / 10.0,
            is_removable: disk.is_removable(),
            kind: format!("{:?}", disk.kind()),
        });
    }

    // Birincil sistem bölümü (/ veya C:\) önce, ardından toplam kapasiteye göre azalan sırala
    results.sort_by(|a, b| {
        let a_primary = a.mount_point == "/" || a.mount_point.eq_ignore_ascii_case("C:\\");
        let b_primary = b.mount_point == "/" || b.mount_point.eq_ignore_ascii_case("C:\\");
        b_primary
            .cmp(&a_primary)
            .then_with(|| b.total_bytes.cmp(&a.total_bytes))
    });

    results
}
