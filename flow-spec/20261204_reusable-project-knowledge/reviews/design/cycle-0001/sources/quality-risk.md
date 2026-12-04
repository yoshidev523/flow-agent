---
schema_version: flow/review-source-v2
revision: 1
phase: design
review_stage: design
review_cycle_id: design-cycle-0001
target:
  path: artifacts/design.md
  revision: 1
  sha256: 0b1e24db3fc10f35ff1e8327b51c84cb73b3f1b391106e8b35a84478e7ddd7df
design: null
source_id: quality-risk
source_kind: ai
status: changes_required
findings:
  - id: QR-001
    classification: gate
    resolution: revise
    decision_refs: []
    target: 要件1・2・4・6と制約
    problem: 提案時の差分と根拠に含められる情報の公開範囲が未定義で、閲覧範囲の狭い入力内容を承認前に永続化できてしまう。
    evidence: 要件1・2は共有資料とチケットの再利用範囲を広げ、要件4・6は根拠と具体内容を提示する。既存割り込みは差分を結果と提示全文へ保存し、Flowの保存手順は機密を対象外とする。D-002の正本と採否経路は文書への更新を制限するが、提案の記録にも元資料の公開範囲を適用する条件は明示されていない。
    instruction: 元資料の閲覧・共有範囲と提案先を照合し、提案・監査へ記録できる根拠や差分をその範囲に限る。共有範囲を確認できない内容は根拠の状態を示し、アクセス制御のある正本への参照または確認待ちで扱う条件を明示する。
    completion: 閲覧制限のある資料が入力された場合、今回の入力から得た機密本文や資格情報が、候補提示、監査、より公開範囲の広い文書に転載されず、文書化可能な候補は制約のある参照または共有可能な要約で提示される基準がある。
    judgment: null
failure: null
created_at: "2026-12-04T14:34:30.813Z"
---
# Design品質・リスクレビュー

## 評価結果

入力資料の再利用性を情報単位で判断する条件、採用前の更新制限、確認不能時の継続、変更された根拠の再評価、既存の永続形式の継続を確認した。機密を含む入力から作った提案自体の永続化について、既存の保存制約を満たす条件が必要。

## 指摘

QR-001。共有制限のある資料から、採用前に具体差分や根拠がそのまま別の範囲に記録される経路を塞ぐ。対象範囲で読める正本への参照で代替可能なものは参照を優先する。

## 失敗情報

なし。
