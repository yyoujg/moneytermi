"""unit1~3.json을 검증하고 id·초성 힌트를 붙여 words.json으로 합친다.

실행: python3 -I supabase/content/maekyung-management-20261127/build_words.py
"""
import json, pathlib, re, sys

HERE = pathlib.Path(__file__).parent
ROOT = HERE.parents[2]
FIRST_ID = 1234  # 번들의 마지막 id 1233 다음
CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"
FORBIDDEN = re.compile("[\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u00d7\u00f7]")  # 곱셈·나눗셈 기호도 금지(x, /로 쓴다)
REQUIRED = ["course", "word", "meaning", "detailed_meaning", "news_example", "learning_example", "related_words", "difficulty", "sources", "visuals"]
COURSES = {"l1_t18_1", "l2_t18_1", "l1_t19_1", "l1_t19_2", "l2_t19_1", "l1_t20_1", "l2_t20_1"}


def hint(word: str) -> str:
    # 괄호 안을 빼고 한글은 초성, 숫자는 그대로, 영문 낱말은 첫 글자 대문자(기존 1,233개 중 1,226개와 같은 규칙)
    out = []
    for tok in re.findall(r"[가-힣]|[0-9]|[A-Za-z]+", re.sub(r"\([^)]*\)", "", word)):
        if "가" <= tok <= "힣":
            out.append(CHO[(ord(tok) - 0xAC00) // 588])
        else:
            out.append(tok if tok.isdigit() else tok[0].upper())
    return "".join(out)


def check_blank(v: dict, earlier: tuple = ()) -> list:
    errs = []
    if not (v.get("q") and v.get("sentence") and v.get("blanks") and v.get("feedback")):
        return ["빈칸 필드"]
    marks = re.findall(r"\[\[(\d+)\]\]", v["sentence"])
    if marks != [str(i + 1) for i in range(len(v["blanks"]))] or not 1 <= len(marks) <= 2:
        errs.append(f"빈칸 표시 {marks}")
    outside = re.sub(r"\[\[\d+\]\]", "", v["sentence"]) + " " + v["q"]
    for b in v["blanks"]:
        ans = str(b.get("answer", ""))
        if not ans or len(ans) > 12 or not isinstance(b.get("accept"), list):
            errs.append(f"빈칸 답 형식 {ans}")
        elif ans in outside and ans not in earlier:
            errs.append(f"정답 노출 {ans}")
    return errs


def check_scenarios() -> list:
    errors = []
    lessons = {l["lesson"]: l["words"] for l in json.loads((HERE / "lessons.json").read_text())}
    for i in (1, 2, 3):
        for s in json.loads((HERE / f"scenarios_unit{i}.json").read_text()):
            earlier = []
            if sorted(st["word"] for st in s["steps"]) != sorted(lessons[s["lesson"]]):
                errors.append(f"{s['lesson']}: 단계 용어 불일치")
            if FORBIDDEN.search(json.dumps(s, ensure_ascii=False)):
                errors.append(f"{s['lesson']}: 금지 문장부호")
            for st in s["steps"]:
                if st["type"] not in ("blank", "numeric", "choice"):
                    errors.append(f"{s['lesson']} {st['word']}: 유형 {st['type']}")
                if st["type"] == "blank":
                    errors += [f"{s['lesson']} {st['word']}: {e}" for e in check_blank(st, tuple(earlier))]
                    earlier += [str(b["answer"]) for b in st.get("blanks", [])]
                elif "answer" in st:
                    earlier.append(str(st["answer"]))
                if not st.get("feedback", "").startswith("맞아."):
                    errors.append(f"{s['lesson']} {st['word']}: 피드백 시작")
    return errors


def main() -> int:
    content = json.loads((ROOT / "src/content/content.json").read_text())
    existing = {w["word"] for w in content["words"]}
    units = [json.loads((HERE / f"unit{i}.json").read_text()) for i in (1, 2, 3)]
    words = [w for unit in units for w in unit]
    new_names = {w["word"] for w in words}
    errors = []
    for w in words:
        name = w.get("word", "?")
        missing = [k for k in REQUIRED if k not in w]
        if missing:
            errors.append(f"{name}: 빠진 필드 {missing}")
            continue
        if w["course"] not in COURSES:
            errors.append(f"{name}: 알 수 없는 코스 {w['course']}")
        if name in existing:
            errors.append(f"{name}: 기존 용어와 이름 중복")
        for rel in w["related_words"]:
            if rel not in existing and rel not in new_names:
                errors.append(f"{name}: 없는 관련 용어 {rel}")
        if FORBIDDEN.search(json.dumps(w, ensure_ascii=False)):
            errors.append(f"{name}: 금지 문장부호")
        types = [v.get("type") for v in w["visuals"]]
        if types.count("quiz") != 1 or types.count("blank") != 1 or "short" in types:
            errors.append(f"{name}: quiz/blank 개수 {types}")
        for v in w["visuals"]:
            if v.get("type") == "quiz" and (len(v.get("options", [])) != 4 or v.get("answer") not in range(4) or not v.get("lessonCheck")):
                errors.append(f"{name}: 4지선다 형식")
            if v.get("type") == "blank":
                errors += [f"{name}: {e}" for e in check_blank(v)]
            if v.get("type") == "numeric" and not isinstance(v.get("answer"), (int, float)):
                errors.append(f"{name}: 숫자형 answer")
        if not w["learning_example"].startswith("학습용 가정"):
            errors.append(f"{name}: learning_example 접두어")
        if not hint(name):
            errors.append(f"{name}: 초성 힌트 없음")
    errors += check_scenarios()
    dup = [n for n in new_names if sum(w["word"] == n for w in words) > 1]
    errors += [f"{n}: 새 용어끼리 중복" for n in dup]
    if errors:
        print("\n".join(errors))
        return 1
    out = []
    for i, w in enumerate(words):
        row = {"id": FIRST_ID + i, **{k: w[k] for k in REQUIRED}, "hint": hint(w["word"])}
        out.append(row)
    (HERE / "words.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
    # 앱 번들 scenarios.json은 tesat-reflection-20261127/build_scenarios.py가 경영·TESAT를 합쳐 만든다
    count = lambda t: sum(v["type"] == t for w in words for v in w["visuals"])
    print(f"ok: 용어 {len(out)}개, id {FIRST_ID}~{FIRST_ID + len(out) - 1}, quiz {count('quiz')}, blank {count('blank')}, numeric {count('numeric')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
