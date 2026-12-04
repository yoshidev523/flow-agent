---
schema_version: flow/phase-feedback-v2
revision: 1
phase: plan
target:
  path: artifacts/plan.md
  revision: 1
  sha256: 52e4a9b984dca61ee03e281841b0650434f85000730df95f695a8a1c2a165a27
operation: revise
created_at: "2026-12-04T14:46:15.837Z"
items:
  - id: F-001
    kind: change
    target: T-001の後続資料の受付とV-001のS6
    instruction: 後続入力を既存イベントへ書く前に共有条件を確認する手順をT-001に明記する。共有できない本文や参照は許可された参照・要約または内容を伏せた未確認の記録で扱い、承認根拠に使う回答原文の要件と区別する。S6に後続回答・自発的feedbackに制限付き内容が直接混在するケースを含める。
    evidence: 現行のinteraction.receivedは原文を保存し、audit.mdの生成でも本文を表示する。資料委譲より先に共有条件を適用する。
    completion: 後続の通常回答・自発的feedbackに再共有できない内容が含まれても該当箇所をinteraction.receivedやaudit.mdに保存せず、共有可能な根拠・通常回答・承認・確認保留を既存契約で扱える。
---
# 成果物

## Feedback

後続資料の保存前に共有条件を確認する手順と検証を具体化する。
