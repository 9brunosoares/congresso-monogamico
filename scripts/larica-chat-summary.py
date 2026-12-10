"""Generate Larica activity counts from a WhatsApp ZIP or UTF-8 text export."""
import argparse
import calendar
from collections import Counter
from datetime import datetime
import json
from pathlib import Path
import re
import unicodedata
from zipfile import ZipFile, is_zipfile


def normalized(value):
    return " ".join(unicodedata.normalize("NFKC", value).casefold().split())


HEADER = re.compile(r"^\[(\d{2}/\d{2}/\d{4}), (\d{2}:\d{2}:\d{2})\] ", re.M)


def read_export(path):
    if not is_zipfile(path):
        return path.read_text(encoding="utf-8-sig")
    with ZipFile(path) as archive:
        files = [name for name in archive.namelist() if Path(name).name == "_chat.txt"]
        if len(files) != 1:
            raise ValueError("O ZIP precisa ter um único _chat.txt.")
        return archive.read(files[0]).decode("utf-8-sig")


def summarize(text, aliases):
    members = {normalized(alias): member for member, values in aliases.items() for alias in values}
    text = text.replace("\u200e", "").replace("\u200f", "").replace("\ufeff", "")
    chunks = HEADER.split(text)
    if len(chunks) == 1:
        raise ValueError("Não encontrei mensagens no formato deste histórico.")
    records = []
    dates = []
    for index in range(1, len(chunks), 3):
        day, time, content = chunks[index:index+3]
        at = datetime.strptime(f"{day} {time}", "%d/%m/%Y %H:%M:%S")
        dates.append(at.date())
        author, separator, message = content.strip().partition(": ")
        member = members.get(normalized(author))
        if separator and member and normalized(message) not in {"mensagem apagada", "esta mensagem foi apagada"}:
            records.append((at, member, normalized(message)))

    end = max(dates)
    month_index = end.year * 12 + end.month - 4
    year, month_index = divmod(month_index, 12)
    month = month_index + 1
    start = end.replace(year=year, month=month, day=min(end.day, calendar.monthrange(year, month)[1]))
    if min(dates) > start:
        raise ValueError("O arquivo não cobre os três meses completos antes do último registro.")
    recent = [(at, member, message) for at, member, message in records if start <= at.date() <= end]
    counts = Counter(member for _, member, _ in recent)
    if not counts:
        raise ValueError("Nenhum membro reconhecido na janela do histórico.")
    days = Counter(at.date().isoformat() for at, _, _ in recent)
    hours = Counter(at.hour for at, _, _ in recent)
    return {
        "start": start.isoformat(),
        "end": end.isoformat(),
        "messages": len(recent),
        "stickers": sum("figurinha omitida" in message or "figurinha ocultada" in message for _, _, message in recent),
        "polls": sum(message.startswith("enquete:") for _, _, message in recent),
        "activeDays": len(days),
        "busiestDate": min(days, key=lambda day: (-days[day], day)),
        "busiestDayMessages": max(days.values()),
        "busiestHour": min(hours, key=lambda hour: (-hours[hour], hour)),
        "counts": dict(sorted(counts.items())),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("history", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--aliases", type=Path, default=Path(".private/larica-chat-aliases.json"))
    args = parser.parse_args()
    result = summarize(read_export(args.history), json.loads(args.aliases.read_text(encoding="utf-8-sig")))
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
