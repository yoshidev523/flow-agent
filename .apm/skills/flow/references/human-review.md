# Human reviewの提示契約


FlowがDesignまたはPlanをhuman modeで提示するときは、対象成果物だけでなく、
人間確認へ切り替えた理由と確認対象を同時に提示する。

提示内容は次の順とする。

1. 切替理由: 利用者指定、自動修正上限、またはreview再試行上限
2. 直前のreview cycleの対象revision、mode、status
3. 直前の`phase-review-v2`にあるfindingまたは失敗情報
4. 自動修正後なら、正規化feedbackと新成果物の`Feedback反映`から確認できる修正内容
5. 現在が「既知の未解決懸念あり」か「修正後revisionが未review」か
6. 人間が重点的に確認する項目、対象成果物のpath、回答形式

Flowは`phase-review-v2`、該当feedback、対象成果物、counterだけを根拠にし、
findingを再評価、拡張、縮小しない。自動修正後の新revisionに未解決findingが記録されて
いない場合は、既知の問題があるためではなく修正結果が未reviewであるため人間確認を
求める、と明記する。単に「human reviewが必要」とだけ提示してはならない。

```md
Human reviewが必要です。

- 切替理由: {理由}
- 直前のreview: revision {N} / {mode} / {status}
- 直前の指摘または失敗:
  - {phase-review-v2の内容}
- revision {M}での修正:
  - {feedbackとFeedback反映で追跡できる内容}
- 現在の状態: {既知の未解決懸念あり | 修正後revisionが未review}
- 確認してほしい点:
  - {review対象}
- 成果物: {path}

問題なければ`passed`、変更が必要なら
`changes_required: {変更内容}`と回答してください。
```

利用者指定で最初からhuman modeの場合など、直前のAI reviewや自動修正が存在しない項目は
`該当なし`と明記する。review再試行上限による切替では、findingの代わりにaggregateの
失敗情報と、成果物内容の評価が未完了であることを提示する。

## 人間回答の正規化

Designでは要求原文・採用済み回答、Plan finalでは合意済みDesignを根拠に、
成果物に入った範囲外の追加も確認対象として提示する。縮小・除外の指摘はrevise gate、
実行範囲に含まれていない任意の案はscope_candidateへ正規化する。
今回の採用について人間が推奨や理由を示した場合は、sourceのrecommendationとimpactで
hubへ引き継ぐ。提示対象の選定と採否確認は、集約reviewの確定後に行う。
差し戻しで対象から除外された未処理の候補は、現在の成果物に照らして提案として有効かを確認する。
現cycleに記録する候補には今回の回答と根拠を使う。

全stageで、decision_refsには対象成果物のquestions[].idだけを指定し、該当がなければ `[]` とする。
Implementでは常に `[]` とする。回答が本文の判断IDを参照していれば根拠欄（evidence）に記載する。
Design・Plan finalで分割が提案された場合は[タスク分割の基準](task-splitting.md)を使い、
候補を `kind: task_split` で記録する。レビュー回答と書き出し先・内容の承認は区別する。

## プロジェクト固有ルール

適用するAGENTS.mdと正本文書、確認済み・未確認の項目と根拠も提示する。
人間に適合／不適合／対象外／確認不能と理由を確認してもらい、human sourceの
project_knowledgeへ正規化する。確認していない項目を適合として補完しない。
AI reviewerは起動しない。文書の鮮度とアクセス不能はproject-knowledge.mdに従う。

## Implementの人間レビュー

completed Implement、ready Planとcode snapshotを渡し、base..head差分と必要な接続先を確認してもらう。
correctness・maintainability・project規約を同じsourceで評価し、未確認事項を成功へ読み替えない。
Flowは回答をreviews/implement/cycle-{number}/sources/human.mdへ正規化する。
phase/review_stageはimplement、designはnull、codeは対象Implementと一致させる。
AI reviewerを併用せず、hubはこの1sourceだけを集約する。コードの変更は新cycleで再評価する。
Plan内の修正はrevise feedback、上流判断変更は人間承認付き再計画を使う。
