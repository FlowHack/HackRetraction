"""Пути плагина HackRetraction.

Единственная разрешённая зона записи — data_dir() Orca Slicer
(поднимаемся от __file__ до папки orca_plugins). Вне Orca (pytest,
разработка) используется fallback — родительская папка пакета.
"""

import errno
import os
from pathlib import Path
from tempfile import NamedTemporaryFile

from .logging import _LOGGER


def _publish_new_file(tmp: Path, path: Path) -> None:
    """Publish a finished temporary file without replacing a concurrent export."""
    if os.name == "nt":
        tmp.rename(path)  # Windows rename fails when the destination exists.
        return
    try:
        os.link(tmp, path)
    except OSError as exc:
        if exc.errno not in (errno.EPERM, errno.ENOTSUP, errno.ENOSYS):
            raise
        # FAT and some network shares cannot create hard links. Reserve the name
        # exclusively before the same-directory replacement.
        with path.open("xb"):
            pass
        try:
            os.replace(tmp, path)
        except OSError:
            path.unlink(missing_ok=True)
            raise
    else:
        tmp.unlink()


def atomic_write_text(path: Path, text: str, encoding: str = "utf-8", *,
                      overwrite: bool = True) -> None:
    """Атомарная запись текста: временный файл + os.replace."""
    preferred = path.with_name(path.name + ".tmp")
    try:
        stream = preferred.open("x", encoding=encoding)
    except FileExistsError:
        # A concurrent export or another application owns the usual temporary path.
        stream = NamedTemporaryFile(mode="w", dir=path.parent, suffix=".tmp",
                                    encoding=encoding, delete=False)
    tmp = Path(stream.name)
    try:
        with stream:
            stream.write(text)
        if overwrite:
            os.replace(tmp, path)
        else:
            _publish_new_file(tmp, path)
    except (OSError, ValueError):
        try:
            tmp.unlink(missing_ok=True)
        except OSError:
            pass
        raise


def _find_data_dir() -> Path | None:
    """Поднимается от __file__ до папки orca_plugins, возвращает её родителя."""
    for parent in Path(__file__).resolve().parents:
        if parent.name == "orca_plugins":
            return parent.parent
    return None


def _prepare_storage_dir(raw_dir: Path | None, fallback_dir: Path) -> Path:
    """Создаёт папку хранения; при ошибке — fallback (режим разработки)."""
    if raw_dir is None:
        return fallback_dir
    try:
        raw_dir.mkdir(parents=True, exist_ok=True)
        return raw_dir
    except OSError as exc:
        _LOGGER.warning("Не удалось создать %s: %s; fallback %s", raw_dir, exc, fallback_dir)
        return fallback_dir


def data_dir() -> Path | None:
    """Корень данных Orca Slicer (родитель orca_plugins) или None вне Orca."""
    return _find_data_dir()


# Папка хранения плагина: data_dir()/hackretraction или родитель пакета.
_raw_data_dir = _find_data_dir()
STORAGE_DIR = _prepare_storage_dir(
    _raw_data_dir / "hackretraction" if _raw_data_dir else None,
    Path(__file__).resolve().parent.parent,
)

# Файл состояния (последние параметры, настройки UI).
STATE_FILE = STORAGE_DIR / "state.json"
