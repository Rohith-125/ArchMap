from __future__ import annotations

import sys

from archmap.core.models import ExternalImport, ParsedModule, RawImport

STDLIB_MODULES = set(getattr(sys, "stdlib_module_names", set()))


def _top_level(name: str) -> str:
    return name.split(".", 1)[0]


def _is_internal_module(name: str, module_index: set[str]) -> bool:
    return name in module_index


def _classify_external(module: str) -> str:
    top = _top_level(module)
    if top in STDLIB_MODULES:
        return "stdlib"
    return "third_party"


def _resolve_relative_base(current_module: str, is_package: bool, level: int) -> str | None:
    # Base is module's own name if package, otherwise its parent.
    base_parts = current_module.split(".") if current_module else []
    if not is_package:
        base_parts = base_parts[:-1]
    # Remove level-1 trailing parts.
    remove = max(level - 1, 0)
    if remove > len(base_parts):
        return None
    if remove:
        base_parts = base_parts[: len(base_parts) - remove]
    return ".".join(base_parts)


def resolve_imports_for_module(
    parsed: ParsedModule,
    module_index: set[str],
    successful_modules: set[str] | None = None,
) -> tuple[list[tuple[str, str, int]], list[ExternalImport]]:
    """Resolve imports for a parsed module.

    Returns:
        internal_edges: list of (target_module, import_type, line)
        external_imports: list of ExternalImport
    """
    internal: list[tuple[str, str, int]] = []
    external: list[ExternalImport] = []
    current = parsed.file.module_name
    is_package = parsed.file.rel_path.endswith("/__init__.py") or parsed.file.rel_path == "__init__.py"
    successful = module_index if successful_modules is None else successful_modules

    for raw in parsed.imports:
        if raw.kind == "import":
            _resolve_import_statement(raw, module_index, successful, internal, external)
        else:
            _resolve_from_statement(raw, current, is_package, module_index, successful, internal, external)

    # Deduplicate external imports while preserving determinism.
    seen_ext: set[tuple[str, str, int]] = set()
    deduped_ext: list[ExternalImport] = []
    for item in external:
        key = (item.module, item.category, item.line)
        if key in seen_ext:
            continue
        seen_ext.add(key)
        deduped_ext.append(item)
    deduped_ext.sort(key=lambda e: (e.line, e.module, e.category))
    return internal, deduped_ext


def _resolve_import_statement(
    raw: RawImport,
    module_index: set[str],
    successful_modules: set[str],
    internal: list[tuple[str, str, int]],
    external: list[ExternalImport],
) -> None:
    # `import a.b.c` -> link to a.b.c if exact match exists.
    module = raw.module
    if not module:
        external.append(ExternalImport(module="<unknown>", category="unresolved", line=raw.line))
        return
    if _is_internal_module(module, module_index):
        if module in successful_modules:
            internal.append((module, raw.import_type, raw.line))
        else:
            # Broken/skipped internal target.
            external.append(ExternalImport(module=module, category="unresolved", line=raw.line))
        return

    # If top-level name is internal but exact module missing (e.g. broken internal target), unresolved.
    top = _top_level(module)
    if top in module_index or any(m == top or m.startswith(top + ".") for m in module_index):
        external.append(ExternalImport(module=module, category="unresolved", line=raw.line))
        return

    external.append(ExternalImport(module=module, category=_classify_external(module), line=raw.line))


def _resolve_from_statement(
    raw: RawImport,
    current_module: str,
    is_package: bool,
    module_index: set[str],
    successful_modules: set[str],
    internal: list[tuple[str, str, int]],
    external: list[ExternalImport],
) -> None:
    # Resolve base X
    if raw.level > 0:
        base = _resolve_relative_base(current_module, is_package, raw.level)
        if base is None:
            external.append(ExternalImport(module=(raw.module or ("." * raw.level)), category="unresolved", line=raw.line))
            return
        if raw.module:
            x = f"{base}.{raw.module}" if base else raw.module
        else:
            x = base
        x = x.strip(".")
        if not x:
            external.append(ExternalImport(module="." * raw.level, category="unresolved", line=raw.line))
            return
    else:
        if not raw.module:
            external.append(ExternalImport(module="<unknown>", category="unresolved", line=raw.line))
            return
        x = raw.module

    # star import
    if raw.is_star:
        if _is_internal_module(x, module_index):
            if x in successful_modules:
                internal.append((x, raw.import_type, raw.line))
            else:
                external.append(ExternalImport(module=x, category="unresolved", line=raw.line))
            return
        if raw.level > 0 or _is_internal_top_level(x, module_index):
            external.append(ExternalImport(module=x, category="unresolved", line=raw.line))
        else:
            external.append(ExternalImport(module=x, category=_classify_external(x), line=raw.line))
        return

    # from X import n,...
    resolved_any = False
    unresolved_names: list[str] = []
    for name in raw.names:
        if name == "*":
            continue
        candidate = f"{x}.{name}"
        if _is_internal_module(candidate, module_index):
            if candidate in successful_modules:
                internal.append((candidate, raw.import_type, raw.line))
            else:
                external.append(ExternalImport(module=candidate, category="unresolved", line=raw.line))
            resolved_any = True
            continue
        if _is_internal_module(x, module_index):
            if x in successful_modules:
                internal.append((x, raw.import_type, raw.line))
            else:
                external.append(ExternalImport(module=x, category="unresolved", line=raw.line))
            resolved_any = True
            continue
        # miss
        unresolved_names.append(candidate)

    if resolved_any:
        # If we resolved to an internal target but it was broken, we recorded unresolved above.
        return

    # Nothing resolved.
    if raw.level > 0 or _is_internal_top_level(x, module_index):
        # relative import miss or absolute import whose top-level is internal => unresolved
        # report one entry per unresolved name when possible
        if unresolved_names:
            for candidate in unresolved_names:
                external.append(ExternalImport(module=candidate, category="unresolved", line=raw.line))
        else:
            external.append(ExternalImport(module=x, category="unresolved", line=raw.line))
    else:
        external.append(ExternalImport(module=x, category=_classify_external(x), line=raw.line))


def _is_internal_top_level(module: str, module_index: set[str]) -> bool:
    top = _top_level(module)
    return top in module_index or any(m.startswith(top + ".") for m in module_index)
