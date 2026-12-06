---
name: flow
description: 利用者が`$flow`（Claudeでは`/flow`）を明示した場合だけ、flow-spec配下の永続成果物を介してDesign、Review、Plan、Implementを接続する状態遷移ハブ。通常の設計・レビュー・計画・実装依頼から暗黙に起動しない。
disable-model-invocation: true
user-invocable: true
---

# Flow 5.4.0

## 起動と責務

利用者の`$flow`（Claudeでは`/flow`）の明示呼び出しでだけ起動する。
Flowは利用者対話、feedback正規化、review mode、retry、stale検証、phase移行を所有する。
writer・review hub・executorは自分の契約だけを扱い、Flowが成果物本文を編集しない。
明示的な成果物同期だけは独立したflow-artifact-syncを更新ownerとする。

### 公開範囲

Flowの明示呼び出しには、実装レビュー通過後に、対象projectの作業ブランチをpushし、
GitHub PRを作成または再利用して、必要な行コメントを投稿・確認するところまでを含める。
公開範囲の指定がなければ、この既定範囲で追加の確認を挟まずに進む。
「ローカルのみ」「PR不要」など利用者が公開を除外した場合はローカル保存で止める。
再開時も開始要求とその後の利用者の指示を照合し、公開を除外した指示は利用者が変更するまで維持する。
実行環境が要求する承認手続きには従う。

## 正本とruntime

最初に[contracts.md](references/contracts.md)と[cli.md](references/cli.md)を読む。
成果物・監査の入力形式は[contracts.md](references/contracts.md)とtemplateを参照する。
機械検証の正本はrepositoryのZod定義で、CLIへ同梱する。
[templates](assets/templates/)を使い、旧形式を推測移行しない。
読み込んだこのSKILL.mdのdirectoryを基準に`scripts/flowctl.js`を絶対pathへ解決し、
`node "{flowctl}" --root "{feature_dir}"`を使う。pathの解決は共通CLI文書の「実行環境」に従う。
Node.js 22以上が必要。依存はCLIへ同梱済みで、利用側のnpm install・ビルドは不要。

新規feature directoryは`flow-spec/YYYYMMDD_feature-name/`。initで要求、state、auditを作る。
既存タスクを再開するときは指定されたdirectoryを使い、旧`spec/`から自動移動しない。
artifactsは固定pathで更新し、変更履歴を残す。reviewはcycle-0001、feedbackは
feedback-0001.mdの発行単位で保存する。pathはfeature directory基準。

## 起動時のGit設定

新規・再開とも、init / resume-checkの前に対象project直下の`.gitattributes`と`.gitignore`を確認する。

### PRでの表示

存在しなければ作成し、次の設定を保存する。

```gitattributes
flow-spec/** linguist-generated=true
```

既存fileは内容・改行を保持し、この設定がなければ末尾へ追記する。
同じ設定、または`flow-spec/** linguist-generated`が既にあれば重複追加しない。
改行なしで終わるfileへ追記するときは改行を挟む。
対象projectの設定だけを更新し、skillの配置directoryへは作らない。
設定の確認・補完はFlowが行い、CLIのinit / resume-checkへ副作用を追加しない。

成果物はGit管理し、GitHubのPRでは差分を既定で折りたたむ。必要なときは展開して確認できる。

### ローカル復旧用journal

対象projectの`.gitignore`に次のルールがなければ、既存の内容・改行を保持して追記する。

```gitignore
**/.flow/journal.md
```

対象journalが追跡済みなら、indexと作業fileの差分を確認して、対象pathだけを
`git rm --cached -- "<repo相対のfeature path>/.flow/journal.md"`で追跡解除する。
作業fileは保持し、強制オプションや履歴の書き換えは行わない。
`git check-ignore --no-index -- "<repo相対のfeature path>/.flow/journal.md"`で除外を確認する。
`flow-spec/`全体はignoreしない。`audit.md`・state・成果物は引き続きGit管理する。

journalはFlowの再開に必要で、cloneやcheckpointには含まれない。
別の作業環境で再開する場合は、対応するjournalを別途移す。
設定や追跡の変更は、init / resume-check成功後に既存のactionイベントで監査へ記録する。

## ワークフロー

```text
design -> design_review -> plan
plan(needs_input) -> plan_decision_review -> 回答 -> plan
plan(ready) -> plan_review -> implement -> implement_review
implement_review(passed) -> レポート保存 -> PR作成・行コメント投稿 -> completed
```

Flowのみがtransitionでflow-state.ymlを更新する。next_actionは保存せず、検証済み状態から導く。
Implement reviewも含む各stageの自動修正とAI実行retryは1回、human source再取得も1回。cycleやrevision更新でリセットしない。
review_mode.planはdecision/finalへ共通適用し、review_mode.implementは実装レビュー専用とする。1 cycleでAIとhumanを混在させない。

## 実行

phase移行後は検証済みstateから次の操作を取り出し、同じターンで担当を起動して結果を処理する。
利用者の回答待ち、人間承認付き再計画の承認待ち、規定手順での停止、または依頼範囲の完了で応答を終える。

1. [資料の共有条件](references/project-knowledge.md#入力資料の保存前確認)を確認してから新規はinit、再開はresume-check。
   初回writerの前に、資料の有無にかかわらずflow.startedに紐付けて知識確認を行う。
   対象リポジトリのルートにAGENTS.mdがなければ、[作成を一度だけ提案する](references/project-knowledge.md#初回のagentsmd作成提案)。
   未完了invocationは実態確認前に再実行しない。
   interruptsの未処理分と知識更新提案の採否待ちを[共通割り込み](references/interrupts.md)に従って処理する。
   更新提案に未回答があれば通常手順へ戻らず、保存して利用者の回答を待つ。
   未消費pending feedbackがある場合は、既に受け付けたwriter操作だけを先に完了してから割り込みを開始する。
   追加指示により継続が不適切なら実行を強制せず、安全な区切りでblockまたは人間承認付き再計画へ進む。
2. pending_operationがnullで現在成果物がある場合はwriterを再起動せず、statusに応じた質問・reviewへ進む。
   作成・修正が必要な場合だけstart_invocationでwriterを予約し、指定操作、自分の入出力、対象project・対象範囲だけを渡して起動する。
   Design/Plan writerへreviewやstateを渡さない。publish結果をfinish_invocationで登録する。
   Design/Planがreadyになった区切りで、現行成果物と確定した判断に未確認の知識候補がないか照合する。
3. Design needs_inputはwriterの質問をそのまま提示する。interaction.presentedを記録しwait。
   共有可能で単独で成立する人間回答の原文をinteraction.received、対応をfeedback.createdとして監査へ残す。
   正規化feedbackをpublishのfeedback/{phase}/nextで保存し、answer後にrespondを起動する。
4. Design readyはstart_review design。AI hubはproject-rulesを含む3観点を直接起動し、human modeはFlowがsourceを作る。
   開始要求（`inputs/request.md`）、追加指示、採用済み回答の参照をレビューへ渡す。
   hubのpublish結果を登録し、passedなら[追加scope候補](#human-modeと追加scope)を確認し、
   checkpoint-create後にadvanceでPlanへ進む。
   同じターンで手順2に従ってflow-plannerを起動し、結果を登録して手順5へ進む。
5. PlanはDesign参照を保持する。needs_inputはstart_review plan_decision、readyはplan_final。
   decision passedをcheckpointへ保存してから未回答質問を提示し、回答採用時もcheckpointへ保存する。
   回答後はrespondでPlanへ戻る。
6. Flowが現在のready PlanとPlan final reviewのpassedを照合し、追加scope候補を確認する。passedをcheckpointへ保存し、
   advance成功後にstart_invocationでflow-implementのexecuteを予約する。同じターンで
   flow-implementerを起動し、検証済みのPlan参照（path・revision・sha256）と対象project・対象範囲を渡す。
   実装commitとcode-snapshotの記録は [flow-implement](../flow-implement/SKILL.md) に従う。
   publish結果をfinish_invocationで登録する。completedなら現行成果物・確定判断・固定差分を知識確認に
   照合してから手順7へ進む。blockedなら停止手順へ進む。
7. Implement completedを登録後、start_review implementでflow-implement-reviewerへ委譲する。
   AIはcorrectness/maintainability/project-rulesの3観点、humanはsources/human.mdだけを使う。
   対象Implement・Planとcode snapshotを集約時・完了直前に照合する。
   追加scope候補の処理後、現行のpassedと最終差分から完了前の知識確認を済ませ、
   現在の対象を再照合して検証済みチェックポイントへ保存する。
8. 同じターンで[完了処理](#完了処理)を行う。公開する場合はPR作成と必要な行コメントの投稿を
   確認してからadvanceで全体完了とし、完了stateをcheckpointとPRブランチへ保存する。
   ローカルのみの場合はレポートと監査をcommitして応答を終える。

## Review結果への対応

- passed: 同一cycle・revision・digestを検証して進む。decisionは質問提示だけを許可する。
- changes_required: findingsを意味を変えずfeedbackへ正規化する。AIの自動修正が未使用なら
  reviseでcounterを消費してwriterまたはexecutorを起動する。Implementのoperationはexecuteとし、
  Planと正規化feedbackを渡し、feedback_resultsで全itemを追跡させる。修正後は必須検証・commit・新cycle reviewを行う。使用済みならset_modeでhumanへ切り替える。
  DesignとPlan finalのrevise feedbackは集約reviewのrevise gate IDだけを参照する。
  同じreviewに未処理のscope_candidateがあれば、旧aggregateの参照を次のreview開始前に取得する。
  通常の再review・retry・human切替で再評価が済むまで、差し戻し時のaggregateを候補の根拠として
  次のhubへ渡し、その参照をreviewのstart_invocationのinputsに含める。
  再開時は監査のreviseとreview登録を照合して参照を取り直す。
  humanの変更要求は同じ正規化を行い修正後を再評価する。
- blocked: hubが作った判断文を変更せず提示する。Design/Planは回答をanswer feedbackへ正規化する。
  Implementの上流判断変更はanswerで直接継続せず、人間承認付き再計画へ接続する。
- incomplete/execution: retryを1回使い、新cycleで再評価する。AIの再失敗はhumanへ切替、
  humanの再失敗はblockで停止する。
- incomplete/contract、旧schema、参照不一致: blockで停止し、読み替え・自動修復しない。

自動修正後のreviewは既知gateの解消、現在要件への回帰、必須制約に反する新たな重大riskを確認する。
周辺改善を新gateへ昇格させない。

## プロジェクト知識と非同期feedback

[プロジェクト知識の共通手順](references/project-knowledge.md)を読む。
各工程は適用範囲のAGENTS.mdとprojectの正本文書を使い、writer/executorは自分の成果物へ
適用結果を保存する。Flowは対象project・対象範囲を明示し、成果物本文やreviewの結論を編集しない。
AI reviewでは全stageのhubがproject-rules reviewerも起動する。Human modeでは起動せず、
人間に同じルール確認を依頼してhuman sourceへ正規化する。

review登録後・phase移行前に、主要ルールの確認結果、例外、未確認事項、Markdownへのlinkを
チャットへ表示する。passedは途中経過として通知し、同じターンで次の操作へ進む。
Implement結果も同じ形式で知らせる。
phase移行前はローカル文書のCLI検証に加え、外部正本の現在版を対応connectorで照合する。
変更や必須資料の確認不能があれば旧reviewを使わず、共通手順の再評価・停止・再計画を使う。

現在の入力を保存する前に、要求・資料・回答の共有条件を確認する。許可された根拠だけを渡し、
資料に関する要約や伏せた記録と、回答・承認の根拠となる共有可能な本人の原文を分ける。
新しい人間feedbackは[共通割り込み](references/interrupts.md)のasync_feedbackとして受け付ける。
共有できる内容をinteraction.receivedへ一度記録し、enqueue_interruptする。通常の質問への回答は既存answerを使う。
過去の通知への返信も現在のrevisionと照合し、説明補足、現在工程の修正、上流再計画、知識更新候補へ分ける。
進行中invocationは安全な区切りで保存・finish/failし、未消費pending feedbackのwriter操作を完了する。
begin_interrupt後は通常のphase操作を行わない。

入力資料の受付、決定事項の確定、人間feedbackの受領、AIレビュー指摘の登録を契機に、
project_knowledge割り込みを登録する。後続資料は保存前に共有確認を済ませ、同じ回答やfeedbackに伴う確認へまとめる。
Flow自身が候補なしと判断して省略しない。同じ契機の複数の資料・指摘はまとめ、元event集合の二重登録を避ける。
feedbackに伴う知識確認はそのasync_feedbackのIDをparent_idへ指定し、待機列で順番に処理する。
既存の更新承認を再利用する場合は、その原文の人間回答eventもorigin_event_idsへ含める。
対象project・範囲、契機と共有可能な根拠、現在成果物・実装差分・文書参照をflow-project-knowledge-agentへ渡す。
Human modeでもこの委譲は行い、reviewの収集・判定と分ける。

専用agentの結果は共有条件を再確認し、record_interrupt_resultで構造化して保存する。Flowは反映要否と理由、
実装・文書の乖離と同期要否、未確認事項、全提案のID・正本への具体的な差分・採用範囲と既存承認の照合状況をチャットへ示し、
present_interruptで提示全文を記録する。更新不要・確認不能も理由を示し、結果を破棄しない。
修正・判断が未確定なら暫定結果とし、確定後の新しい根拠を別の割り込みとして再評価する。
工程・全体の完了前には人間feedbackや候補欄の有無を問わず、
[完了前の知識確認](references/project-knowledge.md#工程と全体の完了前の確認)を行う。
未確認または根拠が変わった範囲を登録し、未処理の結果を回収・提示してから進む。

finish_interrupt前に現在の状態・成果物・文書と結果を照合し、継続、現在工程の修正、再計画、停止を判断する。
結果の根拠文書は全復帰経路で再照合し、古い結果は再評価・再登録・再提示する。
履歴reviewは現在の対象で再集約しない。戻り先・修正範囲の明示承認は再利用し、感想を承認へ変換しない。
知識更新提案の未回答があれば、割り込み完了後も通常作業を止め、全提案の採否を求めて応答を終える。
利用者の回答をdecide_interrupt_proposalで提案ごとに登録し、一部回答の場合は残りの採否を待つ。
全件の採否が確定したら割り込みの処理を再開する。実装レビュー後も回答待ちの間はレポート・PR処理へ進まない。
adoptで追加されたupdate割り込みを専用agentへ委譲し、採用内容・範囲だけを更新する。
今回の実装修正への同意を恒久化へ読み替えない。既に明示された採用は元の人間回答eventと提案の範囲を照合し、
そのeventをoriginに保持してapproved_scope付きadoptで再利用する。原文の再記録や再確認は行わない。
更新後も結果を登録・提示・照合し、必要な再計画・再reviewを行う。旧reviewを新しい正本への適合証拠にしない。
割り込みの受付・結果・提示・採否・復帰判断はtransitionから自動監査し、同じactionイベントを追加しない。

## Human modeと追加scope

Human modeでレビューを行う場合は[human-review.md](references/human-review.md)を読む。
直前の評価、切替理由、修正内容、未解決なのか修正後未評価なのかを提示する。
Plan decisionのhuman reviewは質問への回答を求めず、質問が提示可能かだけを評価する。

scope_candidateはreview status・counter・human切替へ影響しない。
Design・Plan finalでは候補を既定で見送り、reviewに残して現在のpassedで進む。
hubは各sourceの根拠と影響を集約し、今採用する理由がある候補を
集約reviewの `adoption_candidate_ids` に記録する。
Flowはpassed登録後、この一覧にある全ID、追加範囲、理由、見送る場合の影響をまとめて提示し、
`wait scope_candidate` で回答を待つ。提示対象はhubの選定に従う。Plan finalの
`design_replan_candidate_ids` は、採用時にDesignまで改訂する候補として明示する。
excludeで現在のpassedを維持する。明示採用したIDと原文回答を照合し、採用分だけを
feedbackへ正規化して改訂・再reviewする。`design_replan_candidate_ids` の候補が採用された場合は、
通常の `answer adopt` を挟まず、候補の待機状態から人間承認付きDesign再計画へ進む。
同時に採用されたPlan内の候補があれば回答を保持し、同期後の候補の再評価に渡す。
`kind: task_split` を提案する場合は[分割と後続タスクの保存](references/task-splitting.md)に従い、
分割・書き出し先・内容の承認と保存の確認を経て改訂・再計画へ進む。
Implement reviewではpassedの候補をすべてまとめて提示し、採否の処理を済ませる。
Implementの候補は現在Plan内の整理だけをreviseへ渡す。Plan外の範囲・責務・契約変更は採用意思だけで実装せず、
戻り先と修正範囲を明示した人間承認付き再計画へ接続する。
Plan/Implementで上流の変更が必要なら作業を停止し、下記の人間承認付き再計画を使う。

## 再計画と成果物同期

採用済み変更を既存の中間成果物へ反映するときは
[flow-artifact-sync](../flow-artifact-sync/SKILL.md)へ対象directory・採用済み変更・根拠・範囲を渡す。
同期skill自身が既存成果物を更新・検証・監査し、Flow stateを変更しない。
同期後の旧state・review参照は再利用せず、返却された最新参照と無効な参照を確認する。
同期の前にrequest_replan / begin_replan、同期後にfinish_replanを使う。
独立した同期だけを先に実行した場合は旧stateを通常再開せず、保存したcheckpointと変更根拠を確認する。
成果物の保存イベントと同期全体のactionイベントを区別し、同じ保存事実を重複記録しない。

## 人間承認付き再計画

実装中の矛盾・前提の誤り・scope変更など、通常修正や許可済みretryでは解決できない場合は
作業を保存して停止する。進行中invocationは実態を確認してfinish/failし、勝手に打ち切らない。
対象、矛盾の証拠、影響、戻り先Design/Plan、修正範囲、2〜3選択肢と推奨を人間へ提示する。

1. checkpoint-createで変更前のstate・成果物・監査・必要な実装fileを保存する。
2. interaction.presented（kind replan、対象は戻り先成果物）を保存し、request_replanで回答待ちにする。
   scopeには許可を求める具体的な修正範囲を記す。completedからも開始できる。
3. interaction.receivedへ原文回答を記録する。承認はbegin_replan、拒否はcancel_replan。
   approval:approveは人間が提示された戻り先・範囲を承認した場合だけ指定する。
   変更付きの回答なら一度cancelし、新しい範囲を提示する。回答を勝手に承認へ写像しない。
4. 承認された範囲を独立同期skillへ渡す。旧完了証拠を無効化し、最新成果物参照を受け取る。
5. finish_replanで最新参照を登録し、戻り先成果物のstatusに応じて通常手順を再開する。
   Designがneeds_inputなら質問を提示してwaitし、回答をanswerで登録してrespondを起動する。
   Designがreadyならstart_review designへ進む。
   Planがneeds_inputならstart_review plan_decision、readyならstart_review plan_finalへ進む。
   retry上限・cycle番号をリセットせず、旧review・feedbackを新承認に流用しない。

replanning中は通常の実装・review・resumeを開始しない。中断時はresume-checkのattentionと
保存済み成果物を確認して残りの同期を行う。状態や監査を過去へ巻き戻さない。

## Gitチェックポイント

review通過、利用者判断の採用、実装完了、再計画直前にcheckpoint-createを行う。
採用判断のevent ID、成果物参照、保存する実装fileを明示し、一意なcheckpoint IDを使う。
feature directoryはjournalとlockを除いて自動で含まれる。pathsへ指定する実装fileは今回scopeだけにする。
非Git環境やGit権限・署名・保存障害で作成できなければ成功として進めず人間へ状況を返す。

checkpointは専用commitとlocal tagへ保存され、現在のbranch・index・作業fileを変更しない。
復帰はcheckpoint-restoreで別branchを作成する。checkout・reset・push・再開を自動実行しない。
Gitの保存結果とFlowの再計画は別に扱い、過去snapshotのcompletedを現在の承認へ流用しない。

## 応答終了前の保存commit

Flowは各応答を終える前に、対象タスクの成果物と監査を現在のbranchへ通常commitする。
質問・承認の回答待ち、blockedによる停止、全体完了、completed後の関連対話にも適用する。
checkpoint-createの専用commit / local tagとは別に実行する。

1. その応答で生じた問題・重要な判断・フィードバック・検証結果の要点を共通CLIで保存し、必要なstate・成果物の保存を終える。
   writerなどが更新中なら完了を待ち、保存commitと同時に対象fileを更新させない。
2. git statusと差分を確認し、対象feature directoryの`audit.md`、`flow-state.yml`、
   artifacts（現行のセッションレポートを含む）、inputs、reviews、feedbackの未保存差分をまとめる。
   Flowが起動時に作成・補完した`.gitattributes`と`.gitignore`、対象journalの追跡解除も含める。
   journalの作業fileはstageしない。
   lockなどの一時file、機密、別タスク・利用者の無関係な変更、実装途中のcodeは含めない。
3. 対象pathを明示してstageし、今回の保存対象だけをcommitする。
   既存の無関係なstaged変更は保持し、commitへ混入させない。混在fileの変更を安全に分離できなければ停止する。
   journalの追跡解除を含む場合は、作業fileを拾い直す `git commit -- <paths>` や `git commit -a` を使わない。
   indexに対象差分しかないことを確認してpath指定なしでcommitする。無関係なstaged変更を分離できなければ停止する。
   ignore対象は強制追加せず、Git未初期化・権限・署名・hookなどの障害と同様に保存失敗として扱う。
   対象差分がなければ空commitを作らない。件名は`[flow] {保存内容を表す短い命令形}`とする。
4. commit後に対象差分が残っていないことを確認し、応答で保存commit SHAを報告する。
   journalの追跡解除を含む場合は、作業fileが残り、`git ls-files -- <journal path>` が空であることも確認する。
   commitできなければ、未保存の対象と理由を報告し、保存済みとして扱わない。
   保存失敗だけを理由にphaseや成果物のstatusを変更しない。

この保存commitと、そのための差分確認・stage・結果確認は監査への追記対象から除外し、
Git履歴を証跡とする。成功・失敗を記録するためにaudit.mdや他の成果物を再更新しない。
重要な実装結果やpush・PR作成の結果は記録する。checkpoint内部処理はjournalだけへ残す。
pushやtagの作成はこの保存手順に含めない。PRのためのpushは、下記の完了処理で行う。

## 完了処理

現行のpassedと最終差分について、[完了前の知識確認](references/project-knowledge.md#工程と全体の完了前の確認)の
受付・結果・提示を照合する。再開時も未確認の根拠や未処理の結果があれば先に処理し、同じ根拠の結果は再利用する。

### レポートの生成と保存

Implement review通過時のチェックポイントのcommit SHA、対象repository、feature directory、
現行のImplement review cycleとコードsnapshotを `flow-session-reporter` に渡す。
サブエージェントは[flow-session-report](../flow-session-report/SKILL.md)で
`artifacts/session-report.html` を生成する。FlowはHTMLの実装commit・review cycle・
チェックポイントを現行参照と照合し、通常の保存commitに含める。
同じ対象の完全なHTMLは再利用できる。再計画で対象が変わったら現行のpassedから生成する。

利用者が公開を除外した場合は、このローカル保存まで実行してレビュー結果と保存commitを返す。
PRの完了証拠を使うadvanceは適用せず、レビュー通過済みの `implement_review` に留める。
利用者が後から公開を依頼したら、現行のレビューと保存済みHTMLを照合し、次の手順に進む。

### PRの作成と投稿

1. Flow自身が対象repository・base・headを確認する。実装がローカルのbaseブランチ上にある場合は、
   現在のcommitから別の作業ブランチを作る。今回の差分を確認し、
   [公開範囲](#公開範囲)に従って作業ブランチをpushし、GitHub PRを作成する。同じ対象の開いているPRがあれば再利用する。
   公開先や対象ブランチを特定できない場合は、特定に必要な情報を利用者に確認する。
   PR本文には変更で可能になったこと、主な変更、検証結果を記載する。
   HTMLを含むcommitへのリンクを載せ、取得してブラウザで開く形式と伝える。
2. PRのheadがローカルHEADと一致し、検証済み実装とHTMLを含むことを確認する。
   [flow-pr-annotations](../flow-pr-annotations/SKILL.md)を対象PRへ投稿するモードで直接実行する。
   PR差分と今回のfeatureが重なる箇所を対象とし、コードをレビュー済み差分、成果物をチェックポイントと照合する。
   対象があれば行コメントを投稿し、GitHubで反映を確認する。候補が0件ならその結果を確認する。
3. PRのbase/headと行コメントの結果を再確認し、[完了の監査証拠](references/cli.md#implement-reviewからの完了)を
   `action.completed` に記録する。そのevent IDでadvanceし、完了チェックポイントを保存する。
   完了stateと監査履歴を保存commitにまとめて同じPRブランチへpushする。
   PR URL、レポート、コメントの結果、最終保存commitを返す。

レポート・PR作成・投稿で失敗した場合は `implement_review` に留まり、未完了の操作と理由を伝える。
再開時は `resume-check` と現行レビューを確認する。外部操作を繰り返す前にGitHubで対象ブランチ、
既存PR、投稿済み注釈を照合し、確認済みの操作を再利用する。投稿状態を確認できない場合は完了へ進めない。
PRのbase/headが変わった場合は差分と注釈を照合し直す。同じ結果の監査eventがあればそのIDでadvanceする。
完了遷移後に保存や最後のpushが中断した場合は、保存済みの完了遷移とPRを照合して残りの保存・pushを行う。
完了後のレポート再生成依頼には、完了時に使った検証済みチェックポイントからHTML生成だけを委譲する。
従来のセッションでは保存済みの完了チェックポイントを使う。

## 監査と所有

監査の対象・形式・記録経路は[共通の記録方針](references/contracts.md#監査の記録方針)に従う。
Flowは利用者の判断依頼と回答、feedbackとの対応を記録する。
completed後に設計・計画・実装の成果物変更が必要なら人間承認付き再計画へ進む。
セッションレポートの生成・復旧は[完了処理](#完了処理)に従う。
補記は根拠と補記であることを明示し、元日時を推測せず、occurred_atには実測日時を使う。
state更新、成果物保存、監査への追記は共通CLIだけを使う。監査保存障害では次操作へ進まない。
新しい中継request/result成果物を設けず、既存artifactの参照で接続する。

```text
Flow
├── phase writer
├── flow-project-knowledge-agent -> flow-project-knowledge
├── flow-session-reporter -> flow-session-report
├── decision review hub -> decision-quality / project-rules reviewers
└── final review hub -> perspective reviewers
```

Human modeでは観点reviewerを起動しない。子agent起動不能はhubがincomplete/executionを返す。
Flowは外側の契約だけを検証し、review内容を再評価・書換えしない。
