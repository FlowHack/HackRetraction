"""ExportMixin: сохранение сгенерированного gcode в файл по пути пользователя.

Путь вводит пользователь в UI. Запись вне data_dir() проходит через
CPython-аудит Orca (Yes/No при первом обращении, ответ запоминается).
"""

from __future__ import annotations

import os
from pathlib import Path

from ..constants import DEFAULT_GCODE_FILENAME
from ..errors import ExportError, ExportTargetExists
from ..paths import STORAGE_DIR, atomic_write_text
from .core import CoreMixin


class ExportMixin(CoreMixin):
    """Экспорт gcode: сохранение по пути и путь по умолчанию."""

    def save_gcode(self, path: str, *, overwrite: bool = True) -> str:
        """Сохраняет последний сгенерированный gcode в path. Возвращает путь."""
        gcode = self._gcode
        if not gcode:
            raise ExportError("GCODE ещё не сгенерирован")
        target = Path(path)
        try:
            target = target.expanduser()
            if target.is_dir() or path.endswith((os.sep, os.altsep or os.sep)):
                raise ExportError(self._t("save.need_filename"))
            if not overwrite and target.exists():
                raise ExportTargetExists(str(target))
            atomic_write_text(target, gcode, overwrite=overwrite)
        except FileExistsError as exc:
            raise ExportTargetExists(str(target)) from exc
        except FileNotFoundError as exc:
            if not target.parent.is_dir():
                raise ExportError(self._t("save.missing_folder", path=target.parent)) from exc
            raise ExportError(str(exc)) from exc
        except (OSError, ValueError, RuntimeError) as exc:
            raise ExportError(str(exc)) from exc
        return str(target)

    def default_export_path(self) -> str:
        """Путь по умолчанию для поля сохранения (в разрешённой зоне)."""
        return str(STORAGE_DIR / DEFAULT_GCODE_FILENAME)
