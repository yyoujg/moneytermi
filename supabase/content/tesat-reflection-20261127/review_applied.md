# 검토 결정 반영 (2026-11-27)

T = tesat-reflection-20261127, M = maekyung-management-20261127

1. 장기 퇴출 -> 진입과 퇴출 (T/unit_t1.json): word, meaning, detailed_meaning, news_example, learning_example, quiz(초과이윤 -> 새 기업 진입), blank(진입/퇴출 두 칸)를 장기의 진입과 퇴출 내용으로 바꿈. 다른 unit_*의 related_words에는 이 이름이 없었음. T/scenarios_tesat_b.json tesat_d05-l1 단계 word를 바꾸고 accept의 "장기 퇴출" -> "시장 퇴출", feedback의 용어 표현 수정. T/input_t1.json은 그대로(orig 매핑).
2. 관료제 (M/unit1.json): detailed_meaning, quiz 보기, explanation의 "목표 전도" -> "목표 대치(목표 전도)". M/scenarios_unit*.json에는 언급 없음.
3. 평가절상(tesat_d10-l0), 평가절하(tesat_d10-l1) feedback: 고정환율제에서 정부가 바꾸는 것을 "특히" 평가절상/평가절하라고 하고, 시장에서 오르내리는 건 "보통" 강세/약세라고 부른다로 완화.
4. 누진세 (T/scenarios_tesat_b.json tesat_d04-l2): q의 세율 6%, 15%, 24% -> 5%, 15%, 25%. 이 단계는 빈칸(용어)이라 계산값이 없고, 뒤 비례세 단계(10% 단일 세율)도 이 세율에 의존하지 않아 다른 숫자 변경 없음.
5. 주민세 (T/unit_t2.json): 개인분·사업소분·종업원분 설명 삭제. meaning, detailed_meaning, learning_example, quiz 보기·해설, blank 문장·feedback을 "지방자치단체가 주민과 사업자에게 매기는 지방세"로 일반화.
6. 손해보험 (T/unit_s2.json): detailed_meaning에 질병·상해·간병을 보장하는 제3보험이 따로 있다는 절 추가. blank q "보험은 크게 두 갈래야" -> "보험의 대표적인 두 갈래를 보자".
7. 청약철회권 (T/unit_s2.json): detailed_meaning을 보험은 낸 보험료를 돌려받고 대출은 빌린 돈과 붙은 이자를 돌려주면 계약이 풀린다로 구분. 대출 quiz explanation도 같은 내용으로 수정. learning_example(보험)은 유지.
8. 지급준비제도 (T/scenarios_tesat_e.json tesat_d11-l3): q의 "중앙은행에 맡겨 두라고" -> "지급준비금으로 남겨 두라고", feedback에 지급준비금 = 중앙은행 예치금 + 금고 현금(시재금) 추가.
9. 운전자본 (M/unit3.json): detailed_meaning 첫 문장에 엄밀히는 순운전자본이지만 실무에서 흔히 운전자본이라 부른다는 괄호 추가.
10. 콩도르세 역설 (T/unit_t2.json): category -> 경제 기초 개념. related_words에서 집중투표제 삭제. 공공선택이론은 이미 들어 있어 [공공선택이론, 정부실패] 두 개로 정리.
11. 스미스의 역설 (T/unit_t2.json): news_example을 "...생수 한 병 값이 평소의 몇 배로 뛰었고, 전문가들은 ... 스미스의 역설을 예로 들었다." 기사체로 다시 씀.
12. accept 삭제: 특수채 "공사채"(T/unit_s2.json), 화폐수량설 "교환방정식"(T/unit_t2.json), 보수표 "보상표"(T/scenarios_tesat_b.json tesat_d05-l6).
13. 기업지배구조 (M/scenarios_unit1.json l1_t18_1-l1): numeric(과반 계산) -> choice. 같은 이야기(독립 이사 과반 + 큰 투자 이사회 승인)로 기업지배구조가 무엇에 관한 틀인지 묻는 4지선다, answer 1, feedback "맞아."로 시작하고 "주인을 정하는 문제" 오해를 짚음, hint는 정답 비노출.
14. 경영전략 (M/scenarios_unit2.json l1_t19_1-l0): 보기를 "세 사업을 모두 조금씩 시작해 반응을 보는 일", "재료를 더 싸게 사서 원가를 낮추는 일", "한정된 돈을 어디에 모으고 무엇을 포기할지 정하는 일"(정답, answer 2)로 바꿔 정답에서 용어 이름 제거.
15. 재무레버리지 (M/scenarios_unit3.json l2_t20_1-l2): feedback을 "맞아. D사는 영업이익이 1억 원만 줄었는데 ..."로 이야기 중심으로 다시 씀.
16. T/existing_word_fixes.json 새로 만듦: id 649 할당관세제도(법 범위 안에서 특정 품목 관세율을 한시적으로 낮추거나 높임, 관세할당(TRQ)과 구별). T/scenarios_tesat_d.json tesat_d10-l7 단계 q(오렌지 관세율 30% -> 10% 한시 인하), 보기(관세 면제 -> 관세할당(TRQ)), feedback, hint를 같은 정의로 수정.

빌드: M/build_words.py ok, T/build_terms.py ok, T/build_courses.py 정상 종료(ok 출력 없는 스크립트), T/build_scenarios.py ok.
참고: T/lessons_tesat.json에는 "장기 퇴출"이 남아 있음(지시대로 편집하지 않음, 시나리오 작성용 입력이며 build_scenarios는 courses_new.json 기준으로 검증).
