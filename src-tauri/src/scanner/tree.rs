use std::collections::HashMap;
use std::path::{Path, PathBuf};

/// Sık tekrarlanan dosya uzantılarını u16 kimliklerine eşleyerek milyonlarca
/// düğümde RAM tüketimini minimumda tutar (0 = uzantısız).
#[derive(Debug, Default)]
pub struct ExtensionInterner {
    to_id: HashMap<Box<str>, u16>,
    from_id: Vec<Box<str>>,
}

impl ExtensionInterner {
    pub fn new() -> Self {
        Self {
            to_id: HashMap::new(),
            from_id: vec!["".into()],
        }
    }

    pub fn intern(&mut self, ext: &str) -> u16 {
        if ext.is_empty() {
            return 0;
        }
        let lower = ext.to_ascii_lowercase();
        if let Some(&id) = self.to_id.get(lower.as_str()) {
            return id;
        }
        if self.from_id.len() >= u16::MAX as usize {
            return 0;
        }
        let id = self.from_id.len() as u16;
        let boxed: Box<str> = lower.into_boxed_str();
        self.to_id.insert(boxed.clone(), id);
        self.from_id.push(boxed);
        id
    }

    pub fn resolve(&self, id: u16) -> &str {
        self.from_id
            .get(id as usize)
            .map(|s| s.as_ref())
            .unwrap_or("")
    }
}

/// Diski kirletmeden RAM üzerinde tutulan hafif dosya/klasör düğümü.
/// Tam yol yerine yalnızca düğüm adı ve ebeveyn indeksi saklanır.
#[derive(Debug, Clone)]
pub struct FsNode {
    pub parent: Option<u32>,
    pub name: Box<str>,
    pub size_bytes: u64,
    pub mtime_secs: i64,
    pub ext_id: u16,
    pub is_dir: bool,
}

#[derive(Debug)]
pub struct ScanTree {
    pub root_path: PathBuf,
    pub nodes: Vec<FsNode>,
    pub children: Vec<Vec<u32>>,
    pub extensions: ExtensionInterner,
    pub total_files: u64,
    pub total_dirs: u64,
    pub total_bytes: u64,
    pub skipped_errors: u64,
    pub duration_ms: u64,
}

impl ScanTree {
    pub fn new(root_path: PathBuf) -> Self {
        let root_name = root_path
            .file_name()
            .map(|s| s.to_string_lossy().into_owned())
            .unwrap_or_else(|| root_path.to_string_lossy().into_owned());

        let root_node = FsNode {
            parent: None,
            name: root_name.into_boxed_str(),
            size_bytes: 0,
            mtime_secs: 0,
            ext_id: 0,
            is_dir: true,
        };

        Self {
            root_path,
            nodes: vec![root_node],
            children: Vec::new(),
            extensions: ExtensionInterner::new(),
            total_files: 0,
            total_dirs: 1,
            total_bytes: 0,
            skipped_errors: 0,
            duration_ms: 0,
        }
    }

    pub fn push_node(&mut self, node: FsNode) -> u32 {
        let idx = self.nodes.len() as u32;
        self.nodes.push(node);
        idx
    }

    /// Ağaç tamamlandıktan sonra bottom-up katlama için çocuk indeksini tek geçişte oluşturur.
    pub fn build_children_index(&mut self) {
        self.children = vec![Vec::new(); self.nodes.len()];
        for (idx, node) in self.nodes.iter().enumerate() {
            if let Some(parent_idx) = node.parent {
                if let Some(list) = self.children.get_mut(parent_idx as usize) {
                    list.push(idx as u32);
                }
            }
        }
    }

    /// Yalnızca aday üretilirken ebeveyn zincirinden tam yolu geri kurar.
    pub fn reconstruct_path(&self, idx: u32) -> PathBuf {
        if idx == 0 {
            return self.root_path.clone();
        }
        let mut parts: Vec<&str> = Vec::new();
        let mut current = idx;
        while let Some(node) = self.nodes.get(current as usize) {
            if current == 0 {
                break;
            }
            parts.push(&node.name);
            match node.parent {
                Some(p) => current = p,
                None => break,
            }
        }
        let mut path = self.root_path.clone();
        for part in parts.into_iter().rev() {
            path.push(part);
        }
        path
    }

    pub fn extension_of(&self, idx: u32) -> &str {
        self.nodes
            .get(idx as usize)
            .map(|n| self.extensions.resolve(n.ext_id))
            .unwrap_or("")
    }

    pub fn root_path(&self) -> &Path {
        &self.root_path
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reconstructs_nested_paths_accurately() {
        let mut tree = ScanTree::new(PathBuf::from("/home/user/workspace"));
        let ext_rs = tree.extensions.intern("RS");
        let dir_idx = tree.push_node(FsNode {
            parent: Some(0),
            name: "src".into(),
            size_bytes: 0,
            mtime_secs: 100,
            ext_id: 0,
            is_dir: true,
        });
        let file_idx = tree.push_node(FsNode {
            parent: Some(dir_idx),
            name: "main.rs".into(),
            size_bytes: 4096,
            mtime_secs: 200,
            ext_id: ext_rs,
            is_dir: false,
        });

        assert_eq!(
            tree.reconstruct_path(file_idx),
            PathBuf::from("/home/user/workspace")
                .join("src")
                .join("main.rs")
        );
        assert_eq!(tree.extension_of(file_idx), "rs");
    }
}
