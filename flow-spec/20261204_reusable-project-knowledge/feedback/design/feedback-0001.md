---
schema_version: flow/phase-feedback-v2
revision: 1
phase: design
target:
  path: artifacts/design.md
  revision: 1
  sha256: 0b1e24db3fc10f35ff1e8327b51c84cb73b3f1b391106e8b35a84478e7ddd7df
operation: revise
created_at: "2026-12-04T14:34:31Z"
items:
  - id: F-001
    kind: change
    target: 要件1・2・4・6と制約
    instruction: 元資料の閲覧・共有範囲と提案先を照合し、提案・監査へ記録できる根拠や差分をその範囲に限る。共有範囲を確認できない内容は根拠の状態を示し、アクセス制御のある正本への参照または確認待ちで扱う条件を明示する。
    evidence: 共有資料とチケットから、更新承認前にも具体的な提案と根拠が表示・永続化される。閲覧範囲外への転載を避ける基準が未定義。
    completion: 閲覧制限のある資料から機密本文や資格情報を候補提示、監査、より公開範囲の広い文書に転載せず、許可された参照または共有可能な要約で提示する基準がある。
---
# 成果物

## Feedback

共有範囲を確認したうえで記録・提示する条件を追加する。
