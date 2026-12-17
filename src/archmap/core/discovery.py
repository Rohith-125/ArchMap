from __future__ import annotations

import fnmatch
import os
from pathlib import Path

from archmap.core.models import Diagnostic, DiscoveredFile

IGNORED_DIRS = {".git", ".venv", "venv", "__pycache__", "node_modules"}


def _is_package_dir(path: Path) -> bool:
    return (path / "__init__.py").is_file()


def _find_source_root(scan_root: Path) -> Path:
    # If scan root is itself a package, climb to first parent without __init__.py.
    if _is_package_dir(scan_root):
        current = scan_root
        while _is_package_dir(current.parent) and current.parent != current:
            current = current.parent
        return current.parent

    src = scan_root / "src"
    if src.is_dir() and not (src / "__init__.py").exists():
        # Use src/ as root only for files inside it (handled per-file).
        return scan_root
    return scan_root


def _module_name_for(path: Path, scan_root: Path) -> str:
    source_root = _find_source_root(scan_root)
    src_root = scan_root / "src"
    use_src = src_root.is_dir() and not (src_root / "__init__.py").exists() and _is_relative_to(path, src_root)
    base = src_root if use_src else (source_root if _is_package_dir(scan_root) else scan_root)

    rel = path.relative_to(base)
    parts = list(rel.parts)
    if not parts:
        raise ValueError(f"Cannot compute module name for {path}")
    if parts[-1] == "__init__.py":
        parts = parts[:-1]
    else:
        parts[-1] = parts[-1][:-3]  # strip .py
    if not parts:
        # scanning a single package dir's __init__ at root level
        return path.parent.name
    return ".".join(parts)


def _is_relative_to(path: Path, other: Path) -> bool:
    try:
        path.relative_to(other)
        return True
    except ValueError:
        return False


def _load_gitignore(scan_root: Path) -> list[str]:
    path = scan_root / ".gitignore"
    if not path.is_file():
        return []
    patterns: list[str] = []
    try:
        for line in path.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or line.startswith("!"):
                continue
            patterns.append(line.rstrip("/"))
    except OSError:
        return []
    return patterns


def _matches_gitignore(name: str, rel_path: str, patterns: list[str]) -> bool:
    for pat in patterns:
        # Simple, common-case matching: exact name, glob on name, or glob on relative path.
        if "/" in pat:
            if fnmatch.fnmatch(rel_path, pat) or fnmatch.fnmatch(rel_path, pat.lstrip("/")):
                return True
        else:
            if fnmatch.fnmatch(name, pat):
                return True
    return False


def _should_skip_dir(name: str, dir_path: Path) -> bool:
    if name in IGNORED_DIRS:
        return True
    if (dir_path / "pyvenv.cfg").is_file():
        return True
    return False


def discover_python_files(scan_root: Path) -> tuple[list[DiscoveredFile], list[Diagnostic]]:
    diagnostics: list[Diagnostic] = []
    discovered: list[DiscoveredFile] = []
    seen_modules: dict[str, DiscoveredFile] = {}
    gitignore_patterns = _load_gitignore(scan_root)

    def onerror(err: OSError) -> None:
        diagnostics.append(
            Diagnostic(
                path=_safe_rel_path(Path(err.filename) if err.filename else scan_root, scan_root),
                kind="unreadable",
                message=str(err),
            )
        )

    for root, dirs, files in os.walk(scan_root, topdown=True, onerror=onerror, followlinks=False):
        root_path = Path(root)
        # Prune ignored dirs in place.
        kept_dirs: list[str] = []
        for name in sorted(dirs):
            dir_path = root_path / name
            if dir_path.is_symlink():
                continue
            if _should_skip_dir(name, dir_path):
                continue
            rel_dir = _safe_rel_path(dir_path, scan_root)
            if _matches_gitignore(name, rel_dir, gitignore_patterns):
                continue
            kept_dirs.append(name)
        dirs[:] = kept_dirs

        for name in sorted(files):
            if not name.endswith(".py"):
                continue
            file_path = root_path / name
            rel_path = _safe_rel_path(file_path, scan_root)
            if _matches_gitignore(name, rel_path, gitignore_patterns):
                continue
            # Skip symlinked files.
            try:
                if file_path.is_symlink():
                    continue
                if not file_path.is_file():
                    continue
            except OSError as err:
                diagnostics.append(Diagnostic(path=rel_path, kind="unreadable", message=str(err)))
                continue

            try:
                module_name = _module_name_for(file_path, scan_root)
                rel_path = file_path.relative_to(scan_root).as_posix()
            except Exception as err:  # defensive; should not happen for normal files
                diagnostics.append(Diagnostic(path=_safe_rel_path(file_path, scan_root), kind="unreadable", message=str(err)))
                continue

            item = DiscoveredFile(abs_path=str(file_path), rel_path=rel_path, module_name=module_name)
            existing = seen_modules.get(module_name)
            if existing is not None:
                # Package wins over same-named module file.
                existing_is_pkg = existing.rel_path.endswith("/__init__.py") or existing.rel_path == "__init__.py"
                current_is_pkg = rel_path.endswith("/__init__.py") or rel_path == "__init__.py"
                if existing_is_pkg and not current_is_pkg:
                    diagnostics.append(
                        Diagnostic(path=rel_path, kind="module_collision", message=f"collides with package {existing.rel_path}; package kept")
                    )
                    continue
                if current_is_pkg and not existing_is_pkg:
                    diagnostics.append(
                        Diagnostic(path=existing.rel_path, kind="module_collision", message=f"collides with package {rel_path}; package kept")
                    )
                    # replace
                    discovered = [d for d in discovered if d.module_name != module_name]
                    seen_modules[module_name] = item
                    discovered.append(item)
                    continue
                # two non-packages or two packages with same module name (unlikely) -> keep first, diagnose second
                diagnostics.append(
                    Diagnostic(path=rel_path, kind="module_collision", message=f"collides with {existing.rel_path}; first kept")
                )
                continue

            seen_modules[module_name] = item
            discovered.append(item)

    discovered.sort(key=lambda d: d.module_name)
    diagnostics.sort(key=lambda d: (d.path, d.kind, d.message))
    return discovered, diagnostics


def _safe_rel_path(path: Path, scan_root: Path) -> str:
    try:
        return path.relative_to(scan_root).as_posix()
    except Exception:
        return path.as_posix()
