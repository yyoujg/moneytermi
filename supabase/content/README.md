# 콘텐츠 변경 자료

| 폴더 | 용도 |
|---|---|
| `legacy/` | 과거 평면 apply/rollback/verify SQL과 검증 JSON |
| `<change>/` | 변경별 데이터, 생성기, apply/rollback/verify SQL |

새 콘텐츠 변경은 `<change>/` 폴더를 만들고, 적용·복구·검증 파일을 함께 둔다. `legacy/`는 과거 기록을 보존하는 아카이브다.
