import csv
import io
from typing import Type

from pydantic import BaseModel, ValidationError

from .models import RejectedRow


def parse_csv_rows(content: bytes, model: Type[BaseModel]) -> tuple[list[BaseModel], list[RejectedRow]]:
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        return [], [RejectedRow(row_number=1, reason="CSV must be valid UTF-8")]
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames or any(not name for name in reader.fieldnames):
        return [], [RejectedRow(row_number=1, reason="CSV header is missing or malformed")]
    valid: list[BaseModel] = []
    rejected: list[RejectedRow] = []
    for row_number, row in enumerate(reader, start=2):
        if None in row:
            rejected.append(RejectedRow(row_number=row_number, reason="row has more columns than the header"))
            continue
        if not any(str(value or "").strip() for value in row.values()):
            rejected.append(RejectedRow(row_number=row_number, reason="row is empty"))
            continue
        try:
            valid.append(model.model_validate(row))
        except ValidationError as error:
            reason = "; ".join(f"{'.'.join(str(part) for part in item['loc'])}: {item['msg']}" for item in error.errors())
            rejected.append(RejectedRow(row_number=row_number, reason=reason))
    return valid, rejected
