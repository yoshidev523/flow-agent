import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url),
  f = require("../.test-runtime/flowctl.cjs");
const SCRIPT = path.resolve(".apm/skills/flow/scripts/flowctl.js");
const body = (kind) =>
  "# 成果物\n\n" +
  f.HEADINGS[kind]
    .map((h) => "## " + h + (h === "変更履歴" ? "" : "\n実施内容。"))
    .join("\n\n") +
  "\n";
const question = () => ({
  id: "Q-001",
  question: "保存方針を選ぶ",
  required: true,
  status: "open",
  options: [
    { id: "A", text: "即時保存", impact: "毎回保存" },
    { id: "B", text: "手動保存", impact: "操作が必要" },
  ],
  recommendation: "A",
  reason: "要求に一致",
  assumptions: [],
  answer: null,
});
const task = () => ({
  id: "T-001",
  files: ["app.js"],
  dependencies: [],
  completion: "保存できる",
  verification: "保存テストが成功",
  verification_ids: ["V-001"],
});
class Fixture {
  constructor(t) {
    this.root = fs.mkdtempSync(path.join(os.tmpdir(), "flow-v4-node-test-"));
    t.after(() => {
      fs.rmSync(this.root, { recursive: true, force: true });
      if (this.repository)
        fs.rmSync(this.repository, { recursive: true, force: true });
    });
    this.store = new f.Store(this.root);
    this.store.initialize({
      request_id: "init",
      feature_id: "20261010_example",
      run_id: "run-001",
      text: "保存機能を作る",
    });
  }
  tr(action, args = {}) {
    return this.store.transition({
      request_id: randomUUID(),
      expected_state_revision: this.store.state().state_revision,
      action,
      ...args,
    });
  }
  pub(p, meta, kind) {
    const old = fs.existsSync(this.store.path(p))
      ? this.store.document(p)[2]
      : null;
    const request = {
      request_id: randomUUID(),
      run_id: "run-001",
      target_path: p,
      expected_revision: old?.revision ?? 0,
      expected_sha256: old?.sha256 ?? null,
      document: f.render(
        meta,
        body(kind ?? meta.artifact ?? f.KINDS[meta.schema_version]),
      ),
      change: "内容を確定",
      reason: "要求に対応",
      sections: ["目的"],
      references: [],
    };
    return [this.store.publish(request).artifact, request];
  }
  artifact(
    artifact,
    status = "ready",
    inputs = [],
    operation = "create",
    invocation = "inv-001",
  ) {
    return {
      schema_version: "flow/phase-artifact-v2",
      artifact,
      revision: 1,
      status,
      producer: "flow-" + artifact,
      invocation_id: invocation,
      operation,
      updated_at: f.now(),
      inputs,
      questions: status === "needs_input" ? [question()] : [],
      feedback_results: [],
      tasks: artifact === "plan" && status === "ready" ? [task()] : [],
      verification_plan:
        artifact === "plan" && status === "ready"
          ? [{ id: "V-001", command: "node --test", required: true }]
          : [],
      handoff_checks:
        artifact === "plan" && status === "ready"
          ? [
              "scope",
              "files",
              "responsibilities",
              "interfaces",
              "errors",
              "dependencies",
              "completion",
              "verification",
            ].map((id) => ({ id, status: "ok", reason: "計画に記載" }))
          : [],
    };
  }
  writer(
    artifact,
    status = "ready",
    operation = "create",
    inputs = null,
    meta = null,
  ) {
    const invocation = randomUUID();
    inputs ??= artifact === "plan" ? [this.store.state().artifacts.design] : [];
    this.tr("start_invocation", {
      invocation_id: invocation,
      component: "flow-" + artifact,
      operation,
      inputs,
    });
    meta ??= this.artifact(artifact, status, inputs, operation, invocation);
    meta.invocation_id = invocation;
    const [ref] = this.pub("artifacts/" + artifact + ".md", meta);
    this.tr("finish_invocation", { invocation_id: invocation, outputs: [ref] });
    return ref;
  }
  source(sourceId, findings = [], failure = null) {
    const ar = this.store.state().active_review;
    return {
      schema_version: "flow/review-source-v2",
      revision: 1,
      phase: f.STAGES[ar.stage][1],
      review_stage: f.STAGES[ar.stage][2],
      review_cycle_id: ar.review_cycle_id,
      target: ar.target,
      design: ar.design,
      ...(ar.stage === "implement"
        ? { code: this.store.reference(ar.target)[0].code }
        : {}),
      source_id: sourceId,
      source_kind: ar.mode,
      ...(sourceId === "project-rules"
        ? {
            project_knowledge: {
              discovery: "対象projectに追加の規約なし",
              completeness: "complete",
              documents: [],
              checks: [],
            },
          }
        : {}),
      status: failure ? "unable" : f.findingStatus(findings),
      findings,
      failure,
      created_at: f.now(),
    };
  }
  review(
    stage,
    findings = [],
    failure = null,
    missing = false,
    { adoptionIds = [], replanIds = [], priorReview } = {},
  ) {
    this.tr("start_review", { stage });
    const ar = this.store.state().active_review,
      paths = [];
    for (const id of ar.mode === "ai" ? f.EXPECTED[stage] : ["human"]) {
      const p = path.posix.join(
        path.posix.dirname(ar.path),
        "sources",
        id + ".md",
      );
      paths.push(p);
      if (!missing) this.pub(p, this.source(id, findings, failure));
    }
    if (ar.mode === "human" && !missing) {
      const response = this.interact("human_review", ar.target, ["HR-001"]);
      this.tr("answer", {
        response_event_id: response.event_id,
        feedback_path: null,
        source_path: paths[0],
        scope_disposition: null,
      });
    }
    const result = this.store.reviewCheck(
        stage,
        ar.target,
        ar.design,
        ar.review_cycle_id,
        ar.mode,
        paths,
      ),
      meta = {
        ...result,
        schema_version: "flow/phase-review-v2",
        revision: 1,
        created_at: f.now(),
        mode: ar.mode,
        ...(result.status === "passed" &&
        (stage === "design" || stage === "plan_final") &&
        adoptionIds !== null
          ? { adoption_candidate_ids: adoptionIds }
          : {}),
        ...(result.status === "passed" &&
        stage === "plan_final" &&
        replanIds !== null
          ? { design_replan_candidate_ids: replanIds }
          : {}),
      },
      invocation = randomUUID();
    this.tr("start_invocation", {
      invocation_id: invocation,
      component: {
        design: "flow-design-review",
        plan_decision: "flow-plan-decision-review",
        plan_final: "flow-plan-review",
        implement: "flow-implement-review",
      }[stage],
      operation: "review",
      inputs: priorReview ? [ar.target, priorReview] : [ar.target],
    });
    const [ref] = this.pub(ar.path, meta);
    this.tr("finish_invocation", { invocation_id: invocation, outputs: [ref] });
    return meta;
  }
  gate(human = false) {
    return {
      id: "G-001",
      classification: "gate",
      resolution: human ? "human_decision" : "revise",
      decision_refs: [],
      target: "受け入れ条件",
      problem: "条件が不足",
      evidence: "要求に条件あり",
      instruction: "条件を追加",
      completion: "条件が記載される",
      judgment: human
        ? {
            id: "D-001",
            question: "条件を採用するか",
            background: "要求の確定が必要",
            options: question().options,
            recommendation: "A",
            reason: "要求に一致",
            answer_format: "AまたはB",
          }
        : null,
    };
  }
  feedback(phase, operation = "respond", targets = ["Q-001"]) {
    const directory = this.store.path("feedback/" + phase),
      number = fs.existsSync(directory)
        ? fs.readdirSync(directory).filter((p) => p.endsWith(".md")).length + 1
        : 1;
    const meta = {
      schema_version: "flow/phase-feedback-v2",
      revision: 1,
      phase,
      target: this.store.state().artifacts[phase],
      operation,
      created_at: f.now(),
      items: targets.map((target, i) => ({
        id: "F-" + String(i + 1).padStart(3, "0"),
        kind: operation === "respond" ? "answer" : "change",
        target,
        instruction: "Aを採用",
        evidence: "利用者回答",
        completion: "回答を反映",
      })),
    };
    return this.pub(
      `feedback/${phase}/feedback-${String(number).padStart(4, "0")}.md`,
      meta,
    )[0];
  }
  event(eventType, data, key = randomUUID(), actor = "flow", causedBy = []) {
    return this.store.auditAppend({
      event_key: key,
      event_type: eventType,
      actor,
      run_id: "run-001",
      invocation_id: null,
      caused_by: causedBy,
      data,
      occurred_at: f.now(),
    });
  }
  deliveryCheckpoint() {
    const feature = path.join(this.repository, "flow-spec", "feature");
    fs.mkdirSync(path.dirname(feature), { recursive: true });
    fs.renameSync(this.root, feature);
    this.root = feature;
    this.store = new f.Store(feature);
    const id = randomUUID();
    f.createCheckpoint(this.store, {
      request_id: id,
      checkpoint_id: "implement-reviewed",
      reason: "レビュー通過時点を保存",
      paths: [],
      decision_event_ids: [],
    });
    return this.store.events()[1].find((e) => e.event_key === id + ":checkpoint-completed");
  }
  recordDelivery(checkpoint, result = "no_annotations", reviewUrls = []) {
    const report = this.store.path("artifacts/session-report.html");
    const pr = "https://github.example.test/team/repo/pull/1";
    const delivery = this.event("action.completed", {
      action: "deliver_pull_request",
      result,
      evidence: [this.git("rev-parse", "HEAD"), f.digest(fs.readFileSync(report)), pr, ...reviewUrls],
    }, randomUUID(), "flow", [checkpoint.event_id]);
    return { delivery_event_id: delivery.event_id };
  }
  saveReport() {
    fs.writeFileSync(this.store.path("artifacts/session-report.html"), "<!doctype html><p>Session report</p>\n");
    this.git("add", "--", "flow-spec/feature/artifacts/session-report.html");
    this.git("commit", "-qm", "save report");
  }
  deliver() {
    const checkpoint = this.deliveryCheckpoint();
    this.saveReport();
    return this.recordDelivery(checkpoint);
  }
  interact(kind, target, ids) {
    const prompt = this.event("interaction.presented", {
      interaction_id: randomUUID(),
      kind,
      target,
      question_ids: ids,
      text: "AかBを選んでください",
    });
    this.tr("wait", { kind, prompt_event_id: prompt.event_id });
    return this.event(
      "interaction.received",
      {
        interaction_id: prompt.data.interaction_id,
        prompt_event_id: prompt.event_id,
        text: "A",
      },
      randomUUID(),
      "human",
    );
  }
  implement(plan, status = "completed", invocation = "inv-x") {
    if (!this.code) {
      this.repository = fs.mkdtempSync(
        path.join(os.tmpdir(), "flow-code-review-"),
      );
      this.git = (...args) => {
        const r = spawnSync("git", ["-C", this.repository, ...args], {
          encoding: "utf8",
        });
        assert.equal(r.status, 0, r.stderr);
        return r.stdout.trim();
      };
      this.git("init", "-q");
      this.git("config", "user.email", "test@example.test");
      this.git("config", "user.name", "Test");
      fs.writeFileSync(
        path.join(this.repository, "app.js"),
        "export const value = 0;\n",
      );
      this.git("add", ".");
      this.git("commit", "-qm", "baseline");
      this.baseCommit = this.git("rev-parse", "HEAD");
      fs.writeFileSync(
        path.join(this.repository, "app.js"),
        "export const value = 1;\n",
      );
      this.git("add", ".");
      this.git("commit", "-qm", "implement");
      this.code = f.codeSnapshot(this.root, {
        repository: this.repository,
        base_commit: this.baseCommit,
        head_commit: this.git("rev-parse", "HEAD"),
      });
    }
    return {
      schema_version: "flow/implement-artifact-v2",
      artifact: "implement",
      revision: 1,
      status,
      producer: "flow-implement",
      invocation_id: invocation,
      operation: "execute",
      updated_at: f.now(),
      plan,
      tasks: [{ id: "T-001", status: "completed", evidence: "app.js変更済み" }],
      verifications: [
        {
          id: "V-001",
          command: "node --test",
          status: "passed",
          required: true,
          reason: "成功",
        },
      ],
      blocker: null,
      commit: this.code.head_commit,
      code: this.code,
    };
  }
}
const fixture = (name, fn) =>
  test(name, async (t) => {
    const x = new Fixture(t);
    await fn(x, t);
  });
fixture("full AI workflow completes and remains terminal", (x) => {
  x.writer("design");
  x.review("design");
  x.tr("advance");
  const plan = x.writer("plan");
  x.review("plan_final");
  x.tr("advance");
  const id = randomUUID();
  x.tr("start_invocation", {
    invocation_id: id,
    component: "flow-implement",
    operation: "execute",
    inputs: [plan],
  });
  const [impl] = x.pub(
    "artifacts/implement.md",
    x.implement(plan, "completed", id),
  );
  x.tr("finish_invocation", { invocation_id: id, outputs: [impl] });
  assert.throws(() => x.tr("advance"), /requires passed Implement review/);
  x.review("implement");
  assert.equal(x.tr("advance", x.deliver()).state, "completed");
  x.store.resumeCheck();
  assert.throws(() => x.tr("advance"), f.FlowError);
});
fixture(
  "Plan decision review precedes question, response, final review",
  (x) => {
    x.writer("design");
    x.review("design");
    x.tr("advance");
    const plan = x.writer("plan", "needs_input");
    assert.throws(
      () =>
        x.tr("wait", { kind: "writer_question", prompt_event_id: "E-000001" }),
      f.FlowError,
    );
    x.review("plan_decision");
    const response = x.interact("review_decision", plan, ["Q-001"]),
      feedback = x.feedback("plan");
    x.tr("answer", {
      response_event_id: response.event_id,
      feedback_path: feedback.path,
      source_path: null,
      scope_disposition: null,
    });
    const inputs = [x.store.state().artifacts.design, feedback],
      meta = x.artifact("plan", "ready", inputs, "respond");
    meta.questions = [{ ...question(), status: "resolved", answer: "A" }];
    meta.feedback_results = [
      { id: "F-001", result: "applied", location: "詳細手順" },
    ];
    x.writer("plan", "ready", "respond", inputs, meta);
    x.review("plan_final");
    assert.equal(x.tr("advance").phase, "implement");
  },
);
fixture("revision history, CAS, publication replay, fixed filename", (x) => {
  const ref = x.writer("design", "needs_input"),
    feedback = x.feedback("design"),
    meta = x.artifact("design", "ready", [feedback], "respond");
  meta.feedback_results = [
    { id: "F-001", result: "applied", location: "受け入れ条件" },
  ];
  const [next, request] = x.pub("artifacts/design.md", meta);
  assert.equal(next.revision, 2);
  const text = fs.readFileSync(x.store.path(ref.path), "utf8");
  assert.match(text, /### revision 1/);
  assert.match(text, /### revision 2/);
  assert.deepEqual(x.store.publish(request).artifact, next);
  assert.throws(
    () => x.store.publish({ ...request, request_id: randomUUID() }),
    f.FlowError,
  );
  assert.equal(
    fs
      .readdirSync(path.dirname(x.store.path(ref.path)))
      .filter((p) => p.endsWith(".md")).length,
    1,
  );
});
fixture(
  "reject duplicate YAML keys, old status/schema, unknown fields",
  (x) => {
    assert.throws(
      () => f.load("status: ready\nstatus: needs_input"),
      f.FlowError,
    );
    for (const update of [
      { schema_version: "flow/phase-artifact-v1" },
      { status: "Approved" },
      { approval: "passed" },
    ])
      assert.throws(
        () =>
          x.pub("artifacts/design.md", { ...x.artifact("design"), ...update }),
        f.FlowError,
      );
  },
);
fixture("ready writer cannot have required open question", (x) => {
  const meta = x.artifact("design");
  meta.questions = [question()];
  assert.throws(() => x.pub("artifacts/design.md", meta), f.FlowError);
});
fixture("task dependency cycle is rejected", (x) => {
  const meta = x.artifact("plan");
  meta.tasks[0].dependencies = ["T-001"];
  assert.throws(() => x.pub("artifacts/plan.md", meta), f.FlowError);
});
fixture("stale digest blocks advance and resume", (x) => {
  const ref = x.writer("design");
  x.review("design");
  const p = x.store.path(ref.path);
  fs.writeFileSync(
    p,
    fs.readFileSync(p, "utf8").replace("実施内容。", "変更された内容。"),
  );
  assert.throws(() => x.tr("advance"), f.FlowError);
  assert.throws(() => x.store.resumeCheck(), f.FlowError);
});
const optionalScope = {
  id: "S-001",
  classification: "scope_candidate",
  decision_refs: [],
  proposal: "別画面のCSV処理も移行する",
  evidence: "今回のCSV出力は移行なしで成立する",
  impact: "別画面の変更と検証が増える",
  recommendation: "別タスク",
};
for (const [stage, phase, nextPhase] of [
  ["design", "design", "plan"],
  ["plan_final", "plan", "implement"],
]) {
  const ready = (x) => {
    const design = x.writer("design");
    if (phase === "design") return design;
    x.review("design");
    x.tr("advance");
    return x.writer("plan");
  };

  fixture(
    `${stage} advances without approval when candidates are deferred`,
    (x) => {
      ready(x);
      const review = x.review(stage, [optionalScope]);
      assert.equal(review.status, "passed");
      const reviewRef = x.store.state().reviews[stage];
      const state = x.tr("advance");
      assert.equal(state.phase, nextPhase);
      assert.equal(state.waiting, null);
      assert.equal(state.pending_feedback, null);
      assert.equal(state.counters[stage].automatic_revision, 0);
      const events = x.store.events()[1];
      assert.equal(
        events.some((event) => event.event_type === "interaction.presented"),
        false,
      );
      assert.ok(
        events.at(-1).data.evidence.some((ref) => ref.path === reviewRef.path),
      );
    },
  );

  fixture(
    `${stage} returns unapproved additions and applies only revise gates`,
    (x) => {
      ready(x);
      const review = x.review(stage, [
        {
          ...x.gate(),
          target: phase === "design" ? "要件" : "タスク分解",
          problem: "未承認の別画面移行が範囲に入っている",
          evidence: optionalScope.evidence,
          instruction: "別画面の移行を今回の範囲から外す",
          completion: "変更と検証が今回のCSV出力に限定される",
        },
        optionalScope,
      ]);
      assert.equal(review.status, "changes_required");
      const priorReview = x.store.state().reviews[stage];
      assert.throws(() => x.tr("advance"), /Review did not pass/);
      const gateId = review.findings.find(
        (f) => f.classification === "gate",
      ).id;
      const candidateId = review.findings.find(
        (f) => f.classification === "scope_candidate",
      ).id;
      const mixed = x.feedback(phase, "revise", [gateId, candidateId]);
      assert.throws(
        () => x.tr("revise", { feedback_path: mixed.path }),
        /Review revision feedback must target a revise gate/,
      );
      assert.equal(x.store.state().counters[stage].automatic_revision, 0);

      const feedback = x.feedback(phase, "revise", [gateId]);
      assert.equal(
        x.tr("revise", { feedback_path: feedback.path }).phase,
        phase,
      );
      const inputs =
        phase === "plan"
          ? [x.store.state().artifacts.design, feedback]
          : [feedback];
      const meta = x.artifact(phase, "ready", inputs, "revise");
      meta.feedback_results = [
        { id: "F-001", result: "applied", location: "スコープ" },
      ];
      const revised = x.writer(phase, "ready", "revise", inputs, meta);
      const renewed = { ...optionalScope, id: "S-002" };
      const selected = [f.EXPECTED[stage][0] + ":S-002"];
      const nextReview = x.review(stage, [renewed], null, false, {
        adoptionIds: selected,
        priorReview,
      });
      assert.equal(nextReview.status, "passed");
      assert.notEqual(nextReview.review_cycle_id, review.review_cycle_id);
      assert.throws(
        () => x.tr("advance"),
        /Scope candidates require disposition/,
      );
      const response = x.interact("scope_candidate", revised, selected);
      x.tr("answer", {
        response_event_id: response.event_id,
        feedback_path: null,
        source_path: null,
        scope_disposition: "exclude",
      });
      assert.equal(x.tr("advance").phase, nextPhase);
    },
  );

  for (const disposition of ["exclude", "adopt"]) {
    fixture(
      `${stage} waits only for proposed candidates and can ${disposition}`,
      (x) => {
        const target = ready(x);
        const selected = f.EXPECTED[stage]
          .slice(0, 2)
          .map((source) => source + ":S-002");
        const { findings, adoption_candidate_ids: proposed } = x.review(
          stage,
          [
            optionalScope,
            {
              ...optionalScope,
              id: "S-002",
              recommendation: "今回の移行に合わせると二重運用を減らせる",
            },
          ],
          null,
          false,
          { adoptionIds: selected },
        );
        const deferred = findings.find(
          (finding) => !proposed.includes(finding.id),
        ).id;
        assert.throws(
          () => x.tr("advance"),
          /Scope candidates require disposition/,
        );
        assert.throws(
          () => x.interact("scope_candidate", target, proposed.slice(1)),
          /Invalid scope candidate prompt/,
        );
        assert.throws(
          () => x.interact("scope_candidate", target, [...proposed, deferred]),
          /Invalid scope candidate prompt/,
        );
        const response = x.interact("scope_candidate", target, proposed);
        assert.deepEqual(x.store.state().waiting.question_ids, proposed);
        assert.throws(
          () => x.tr("advance"),
          /Action requires idle running state/,
        );
        const answer = {
          response_event_id: response.event_id,
          feedback_path: null,
          source_path: null,
          scope_disposition: disposition,
        };
        if (disposition === "exclude") {
          const state = x.tr("answer", answer);
          assert.equal(state.waiting, null);
          assert.equal(state.pending_feedback, null);
          assert.equal(x.tr("advance").phase, nextPhase);
        } else {
          const invalid = x.feedback(phase, "revise", [deferred]);
          assert.throws(
            () => x.tr("answer", { ...answer, feedback_path: invalid.path }),
            /Only adopted candidates may create feedback/,
          );
          const approved = x.feedback(phase, "revise", [proposed[0]]);
          const state = x.tr("answer", {
            ...answer,
            feedback_path: approved.path,
          });
          assert.equal(state.phase, phase);
          assert.equal(state.pending_operation, "revise");
          assert.deepEqual(state.pending_feedback, approved);
          assert.throws(() => x.tr("advance"), /No advance transition/);
        }
        assert.equal(x.store.state().counters[stage].automatic_revision, 0);
      },
    );
  }
}

fixture(
  "scope proposal must name a candidate from the registered review",
  (x) => {
    const target = x.writer("design");
    const present = (candidateIds) =>
      x.event("interaction.presented", {
        interaction_id: randomUUID(),
        kind: "scope_candidate",
        target,
        question_ids: candidateIds,
        text: "この案を今回の範囲に追加しますか",
      });
    const selected = ["requirements:S-001"];
    const early = present(selected);
    x.review("design", [optionalScope], null, false, { adoptionIds: selected });
    assert.throws(
      () =>
        x.tr("wait", {
          kind: "scope_candidate",
          prompt_event_id: early.event_id,
        }),
      /Scope candidate prompt must follow registration of the active review/,
    );
    const other = present(["requirements:S-999"]);
    assert.throws(
      () =>
        x.tr("wait", {
          kind: "scope_candidate",
          prompt_event_id: other.event_id,
        }),
      /Invalid scope candidate prompt/,
    );
  },
);
fixture(
  "hub cannot select a finding outside the aggregate's scope candidates",
  (x) => {
    x.writer("design");
    assert.throws(
      () =>
        x.review("design", [optionalScope], null, false, {
          adoptionIds: ["requirements:S-999"],
        }),
      /Adoption candidates must be unique scope candidate IDs/,
    );
  },
);
fixture(
  "new passed reviews must explicitly record the hub's selections",
  (x) => {
    x.writer("design");
    assert.throws(
      () => x.review("design", [], null, false, { adoptionIds: null }),
      /Passed review must record adoption_candidate_ids/,
    );
    const active = x.store.state().active_review;
    assert.equal(fs.existsSync(x.store.path(active.path)), false);
  },
);
fixture("Plan final must explicitly select Design replan candidates", (x) => {
  x.writer("design");
  x.review("design");
  x.tr("advance");
  x.writer("plan");
  assert.throws(
    () => x.review("plan_final", [], null, false, { replanIds: null }),
    /Passed Plan final review must record design_replan_candidate_ids/,
  );
});
fixture("Plan final replan IDs must come from the hub shortlist", (x) => {
  x.writer("design");
  x.review("design");
  x.tr("advance");
  x.writer("plan");
  assert.throws(
    () =>
      x.review("plan_final", [optionalScope], null, false, {
        replanIds: ["task-readiness:S-001"],
      }),
    /Design replan candidates must be unique selected Plan final candidate IDs/,
  );
});
fixture(
  "adopting a Design-changing Plan candidate requires approved replanning",
  (x, t) => {
    x.writer("design");
    x.review("design");
    x.tr("advance");
    const plan = x.writer("plan");
    const candidate = {
      ...optionalScope,
      proposal: "Designで対象外だった定期CSV配信を追加する",
    };
    const ids = ["task-readiness:S-001"];
    x.review("plan_final", [candidate], null, false, {
      adoptionIds: ids,
      replanIds: ids,
    });
    const response = x.interact("scope_candidate", plan, ids);
    const feedback = x.feedback("plan", "revise", ids);
    assert.throws(
      () =>
        x.tr("answer", {
          response_event_id: response.event_id,
          feedback_path: feedback.path,
          source_path: null,
          scope_disposition: "adopt",
        }),
      /Selected candidate requires approved Design replanning/,
    );
    assert.equal(x.store.state().waiting.kind, "scope_candidate");
    assert.equal(x.store.state().pending_feedback, null);
    checkpointRepository(x, t);
    approveFixtureReplan(x, "design");
    assert.equal(x.store.state().replan.target_phase, "design");
    assert.equal(x.store.state().replan.approved, true);
  },
);
fixture("automatic revision limit then human review", (x) => {
  x.writer("design");
  x.review("design", [x.gate()]);
  const feedback = x.feedback("design", "revise", ["requirements:G-001"]);
  x.tr("revise", { feedback_path: feedback.path });
  const meta = x.artifact("design", "ready", [feedback], "revise");
  meta.feedback_results = [
    { id: "F-001", result: "applied", location: "受け入れ条件" },
  ];
  x.writer("design", "ready", "revise", [feedback], meta);
  x.review("design", [x.gate()]);
  assert.throws(
    () => x.tr("revise", { feedback_path: feedback.path }),
    f.FlowError,
  );
  x.tr("set_mode", {
    stage: "design",
    mode: "human",
    reason: "自動修正上限",
    origin_event_id: null,
  });
  x.review("design");
  x.tr("advance");
  assert.equal(x.store.state().counters.design.automatic_revision, 1);
});
fixture(
  "execution retry limit, human switch, contract failure cannot retry",
  (x) => {
    x.writer("design");
    x.review("design", [], null, true);
    x.tr("retry");
    x.review("design", [], null, true);
    assert.throws(() => x.tr("retry"), f.FlowError);
    x.tr("set_mode", {
      stage: "design",
      mode: "human",
      reason: "retry上限",
      origin_event_id: null,
    });
    x.review("design", [], { kind: "contract", reason: "schema不一致" });
    assert.throws(() => x.tr("retry"), f.FlowError);
    assert.throws(() => x.tr("advance"), f.FlowError);
  },
);
fixture("blocked review requires human answer feedback", (x) => {
  x.writer("design");
  assert.equal(x.review("design", [x.gate(true)]).status, "blocked");
  const response = x.interact(
      "review_decision",
      x.store.state().artifacts.design,
      ["requirements:D-001", "quality-risk:D-001", "project-rules:D-001"],
    ),
    feedback = x.feedback("design", "respond", [
      "requirements:D-001",
      "quality-risk:D-001",
      "project-rules:D-001",
    ]);
  assert.equal(
    x.tr("answer", {
      response_event_id: response.event_id,
      feedback_path: feedback.path,
      source_path: null,
      scope_disposition: null,
    }).phase,
    "design",
  );
});
fixture("mixed source modes fail aggregation", (x) => {
  x.writer("design");
  x.tr("start_review", { stage: "design" });
  const ar = x.store.state().active_review,
    meta = x.source("human");
  meta.source_kind = "human";
  const p = path.posix.join(path.posix.dirname(ar.path), "sources/human.md");
  x.pub(p, meta);
  const result = x.store.reviewCheck(
    "design",
    ar.target,
    null,
    ar.review_cycle_id,
    "ai",
    [p],
  );
  assert.equal(result.status, "incomplete");
  assert.equal(result.failure.kind, "contract");
});
fixture("audit idempotency and event data schema", (x) => {
  const data = {
    decision: "A",
    rule_id: "R-001",
    reason: "要求に一致",
    evidence: [],
    assumptions: [],
  };
  const first = x.event("decision.made", data, "same");
  assert.equal(x.event("decision.made", data, "same").event_id, first.event_id);
  assert.throws(
    () => x.event("decision.made", { ...data, decision: "B" }, "same"),
    f.FlowError,
  );
  assert.throws(
    () => x.event("decision.made", { text: "自由形式" }),
    f.FlowError,
  );
});
function runCli(args, input, options = {}) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    input: typeof input === "string" ? input : JSON.stringify(input),
    encoding: "utf8",
    ...options,
  });
}
function concurrentCli(args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], {
      stdio: ["pipe", "pipe", "pipe"],
    });
    let out = "",
      err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", reject);
    child.on("exit", (code) => resolve({ code, out, err }));
    child.stdin.end(JSON.stringify(input));
  });
}
fixture("five processes append contiguous unique audit records", async (x) => {
  const results = await Promise.all(
    Array.from({ length: 5 }, (_, n) =>
      concurrentCli(["--root", x.root, "audit-append", "--request", "-"], {
        event_key: "parallel-" + n,
        event_type: "action.completed",
        actor: "reviewer-" + n,
        run_id: "run-001",
        invocation_id: null,
        occurred_at: f.now(),
        caused_by: [],
        data: { action: "review", result: "finished", evidence: [] },
      }),
    ),
  );
  for (const r of results) assert.equal(r.code, 0, r.out + r.err);
  assert.equal(x.store.events()[1].length, 6);
});
fixture("truncated audit blocks writes", (x) => {
  fs.appendFileSync(
    x.store.path(".flow/journal.md"),
    "\n## E-000002 — action.started\n",
  );
  assert.throws(
    () => x.event("action.started", { action: "x", detail: "x" }),
    f.FlowError,
  );
});
fixture(
  "publication failure before and after atomic replacement recovers",
  (x) => {
    const original = x.store.atomic.bind(x.store);
    x.store.atomic = () => {
      throw new Error("simulated disk failure");
    };
    assert.throws(() => x.pub("artifacts/design.md", x.artifact("design")));
    x.store.atomic = original;
    assert.throws(() => x.tr("advance"), f.FlowError);
    x.store.resumeCheck(true);
    assert.equal(fs.existsSync(x.store.path("artifacts/design.md")), false);
    x.store.atomic = (name, data) => {
      original(name, data);
      throw new Error("simulated interruption");
    };
    assert.throws(() => x.pub("artifacts/design.md", x.artifact("design")));
    x.store.atomic = original;
    x.store.resumeCheck(true);
    assert.ok(fs.existsSync(x.store.path("artifacts/design.md")));
    assert.equal(x.store.pending().length, 0);
  },
);
fixture("transition replacement interruption recovers", (x) => {
  const original = x.store.atomic.bind(x.store);
  x.store.atomic = (name, data) => {
    original(name, data);
    throw new Error("interruption");
  };
  assert.throws(() =>
    x.tr("block", { reason: "環境障害", resume_condition: "環境復旧" }),
  );
  x.store.atomic = original;
  assert.equal(x.store.resumeCheck(true).state.state, "blocked");
  x.tr("resume", { reason: "環境復旧", evidence: [] });
});
fixture("path escape and escaping symlink are rejected", (x) => {
  assert.throws(() => x.store.path("../outside.md"), f.FlowError);
  fs.symlinkSync(os.tmpdir(), x.store.path("escape"), "dir");
  assert.throws(() => x.store.path("escape/outside.md"), f.FlowError);
});
fixture("standalone leaf publication creates audit without Flow state", (x) => {
  const s = new f.Store(path.join(x.root, "standalone"));
  s.publish({
    request_id: "leaf",
    run_id: "standalone",
    target_path: "artifacts/design.md",
    expected_revision: 0,
    expected_sha256: null,
    document: f.render(x.artifact("design"), body("design")),
    change: "初版",
    reason: "要求整理",
    sections: ["目的"],
    references: [],
  });
  assert.equal(fs.existsSync(s.path("flow-state.yml")), false);
  assert.ok(fs.existsSync(s.path("audit.md")));
});
fixture("handoff and required verification cannot be bypassed", (x) => {
  const meta = x.artifact("plan");
  meta.handoff_checks[0].status = "pending";
  assert.throws(() => x.pub("artifacts/plan.md", meta), f.FlowError);
  const impl = x.implement({
    path: "artifacts/plan.md",
    revision: 1,
    sha256: "0".repeat(64),
  });
  impl.verifications[0].status = "not_run";
  assert.throws(() => f.validateMeta(impl), f.FlowError);
});
fixture("executor cannot change required verification flag", (x) => {
  const [plan] = x.pub("artifacts/plan.md", x.artifact("plan"));
  const meta = x.implement(plan);
  meta.verifications[0].required = false;
  meta.verifications[0].status = "not_run";
  assert.throws(() => x.pub("artifacts/implement.md", meta), f.FlowError);
});
fixture("state mutation without audit is rejected", (x) => {
  const state = x.store.state();
  state.review_mode.design = "human";
  x.store.atomic("flow-state.yml", f.dump(state));
  assert.throws(
    () =>
      x.tr("start_invocation", {
        invocation_id: "inv-x",
        component: "flow-design",
        operation: "create",
        inputs: [],
      }),
    f.FlowError,
  );
  assert.throws(() => x.store.resumeCheck(), f.FlowError);
});
fixture("transition replay does not increment twice", (x) => {
  const request = {
      request_id: "block-once",
      expected_state_revision: 1,
      action: "block",
      reason: "環境障害",
      resume_condition: "環境復旧",
    },
    first = x.store.transition(request);
  assert.deepEqual(x.store.transition(request), first);
  assert.equal(x.store.state().state_revision, 2);
  assert.throws(
    () => x.store.transition({ ...request, reason: "異なる理由" }),
    f.FlowError,
  );
});
fixture("review and feedback are immutable", (x) => {
  x.writer("design", "needs_input");
  const ref = x.feedback("design"),
    [meta] = x.store.document(ref.path);
  assert.throws(() => x.pub(ref.path, meta), f.FlowError);
});
fixture("Plan review feedback cannot revise Design", (x) => {
  x.writer("design");
  x.review("design");
  x.tr("advance");
  x.writer("plan");
  x.review("plan_final", [x.gate()]);
  const ref = x.feedback("design", "revise");
  assert.throws(() => x.tr("revise", { feedback_path: ref.path }), f.FlowError);
  assert.equal(x.store.state().counters.plan_final.automatic_revision, 0);
});
fixture("human hub requires recorded human response", (x) => {
  const response = x.event(
    "interaction.received",
    { interaction_id: "mode-1", prompt_event_id: null, text: "humanで評価" },
    randomUUID(),
    "human",
  );
  x.tr("set_mode", {
    stage: "design",
    mode: "human",
    reason: "利用者指定",
    origin_event_id: response.event_id,
  });
  x.writer("design");
  x.tr("start_review", { stage: "design" });
  assert.throws(
    () =>
      x.tr("start_invocation", {
        invocation_id: "inv-x",
        component: "flow-design-review",
        operation: "review",
        inputs: [x.store.state().artifacts.design],
      }),
    f.FlowError,
  );
});
fixture("response for another prompt is rejected", (x) => {
  const ref = x.writer("design", "needs_input");
  x.interact("writer_question", ref, ["Q-001"]);
  const other = x.event(
      "interaction.received",
      { interaction_id: "other", prompt_event_id: null, text: "A" },
      randomUUID(),
      "human",
    ),
    feedback = x.feedback("design");
  assert.throws(
    () =>
      x.tr("answer", {
        response_event_id: other.event_id,
        feedback_path: feedback.path,
        source_path: null,
        scope_disposition: null,
      }),
    f.FlowError,
  );
});
fixture("standalone recovery does not fabricate Flow state", (x) => {
  const s = new f.Store(path.join(x.root, "leaf")),
    original = s.atomic.bind(s);
  s.atomic = (name, data) => {
    original(name, data);
    if (name === "artifacts/design.md") throw new Error("interrupted");
  };
  assert.throws(() =>
    s.publish({
      request_id: "leaf",
      run_id: "standalone",
      target_path: "artifacts/design.md",
      expected_revision: 0,
      expected_sha256: null,
      document: f.render(x.artifact("design"), body("design")),
      change: "初版",
      reason: "要求整理",
      sections: ["目的"],
      references: [],
    }),
  );
  s.atomic = original;
  assert.equal(s.resumeCheck(true).state, null);
  assert.equal(fs.existsSync(s.path("flow-state.yml")), false);
});
fixture("diverged target is not automatically recovered", (x) => {
  const original = x.store.atomic.bind(x.store);
  x.store.atomic = (name, data) => {
    original(name, data);
    throw new Error("interrupted");
  };
  assert.throws(() => x.pub("artifacts/design.md", x.artifact("design")));
  x.store.atomic = original;
  fs.writeFileSync(
    x.store.path("artifacts/design.md"),
    "unrelated replacement",
  );
  assert.throws(() => x.store.resumeCheck(true), f.FlowError);
  assert.equal(x.store.pending().length, 1);
});
fixture("lost initial state is recoverable from audit", (x) => {
  fs.unlinkSync(x.store.path("flow-state.yml"));
  assert.throws(() => x.store.resumeCheck(), f.FlowError);
  assert.equal(x.store.resumeCheck(true).state.state_revision, 1);
});
fixture("feedback filename allocation and replay", (x) => {
  x.writer("design", "needs_input");
  const ref = x.feedback("design"),
    [meta] = x.store.document(ref.path),
    req = {
      request_id: "auto-feedback",
      run_id: "run-001",
      target_path: "feedback/design/next",
      expected_revision: 0,
      expected_sha256: null,
      document: f.render(meta, body("phase-feedback")),
      change: "回答を保存",
      reason: "利用者回答",
      sections: ["Feedback"],
      references: [],
    },
    result = x.store.publish(req);
  assert.equal(result.artifact.path, "feedback/design/feedback-0002.md");
  assert.deepEqual(x.store.publish(req), result);
});
fixture("standalone aggregate preserves invalid target failure", (x) => {
  const [ref] = x.pub("artifacts/design.md", x.artifact("design"));
  fs.writeFileSync(
    x.store.path(ref.path),
    fs
      .readFileSync(x.store.path(ref.path), "utf8")
      .replace("flow/phase-artifact-v2", "flow/phase-artifact-v1"),
  );
  const result = x.store.reviewCheck(
    "design",
    ref,
    null,
    "design-cycle-0001",
    "ai",
    [
      "reviews/design/cycle-0001/sources/requirements.md",
      "reviews/design/cycle-0001/sources/quality-risk.md",
    ],
  );
  assert.equal(result.status, "incomplete");
  assert.equal(result.failure.kind, "contract");
  x.pub("reviews/design/cycle-0001/review.md", {
    ...result,
    schema_version: "flow/phase-review-v2",
    revision: 1,
    mode: "ai",
    created_at: f.now(),
  });
});
fixture("executor records blocked for invalid Plan but cannot execute", (x) => {
  const [plan] = x.pub("artifacts/plan.md", x.artifact("plan"));
  fs.writeFileSync(
    x.store.path(plan.path),
    fs
      .readFileSync(x.store.path(plan.path), "utf8")
      .replace("status: ready", "status: Approved"),
  );
  const meta = {
    ...x.implement(plan, "blocked"),
    tasks: [],
    verifications: [],
    blocker: "Planのstatusが契約外",
    commit: null,
  };
  const [ref] = x.pub("artifacts/implement.md", meta);
  assert.equal(x.store.document(ref.path)[0].status, "blocked");
  assert.throws(
    () =>
      x.pub("artifacts/implement.md", {
        ...meta,
        status: "in_progress",
        blocker: null,
      }),
    f.FlowError,
  );
});
fixture("templates match schemas and semantic contracts", () => {
  for (const p of fs.readdirSync(".apm/skills/flow/assets/templates")) {
    const [meta, content] = f.markdown(
      fs.readFileSync(".apm/skills/flow/assets/templates/" + p, "utf8"),
    );
    f.validateMeta(meta, content);
  }
});
fixture("CLI emits fixed condition exit code and JSON", (x) => {
  const result = runCli(["--root", x.root, "transition", "--request", "-"], {
    request_id: "bad",
    expected_state_revision: 1,
    action: "advance",
  });
  assert.equal(result.status, 2, result.stdout + result.stderr);
  assert.equal(JSON.parse(result.stdout).code, "condition");
});

fixture(
  "YAML preserves event IDs, timestamps, scalar semantics and rejects non-string keys",
  () => {
    const time = "2026-10-10T00:00:00+09:00";
    assert.deepEqual(f.load(`id: E-000001\ntime: ${time}\nflag: yes`), {
      id: "E-000001",
      time,
      flag: true,
    });
    for (const input of ["1: a", "true: a", "x: &a [*a]", "x: .nan", "x: .inf"])
      assert.throws(() => f.load(input), f.FlowError);
    const shared = { id: "E-000001" };
    assert.deepEqual(f.load(f.dump({ a: shared, b: shared, time })), {
      a: shared,
      b: shared,
      time,
    });
  },
);

fixture(
  "standalone JavaScript runs all commands in ESM and CommonJS projects without dependencies",
  (x) => {
    for (const type of ["module", "commonjs"]) {
      const directory = path.join(x.root, "node-only-" + type);
      fs.mkdirSync(directory);
      fs.writeFileSync(
        path.join(directory, "package.json"),
        JSON.stringify({ type }),
      );
      const isolated = path.join(directory, "flowctl.js");
      fs.copyFileSync(SCRIPT, isolated);
      const root = path.join(directory, "feature");
      const cli = (command, input, extra = []) => {
        const args = ["--root", root, command, ...extra];
        if (input !== undefined) args.push("--request", "-");
        const r = spawnSync(process.execPath, [isolated, ...args], {
          cwd: directory,
          input: input === undefined ? undefined : JSON.stringify(input),
          encoding: "utf8",
          env: { ...process.env, NODE_PATH: "" },
        });
        assert.equal(r.status, 0, r.stdout + r.stderr);
        return JSON.parse(r.stdout).result;
      };
      cli("init", {
        request_id: "init",
        feature_id: "standalone",
        run_id: "run-001",
        text: "単一JSを検証",
      });
      cli("transition", {
        request_id: "invoke",
        expected_state_revision: 1,
        action: "start_invocation",
        invocation_id: "inv-001",
        component: "flow-design",
        operation: "create",
        inputs: [],
      });
      const artifact = cli("publish", {
        request_id: "publish",
        run_id: "run-001",
        target_path: "artifacts/design.md",
        expected_revision: 0,
        expected_sha256: null,
        document: f.render(x.artifact("design"), body("design")),
        change: "初版",
        reason: "検証",
        sections: ["目的"],
        references: [],
      }).artifact;
      cli("transition", {
        request_id: "finish",
        expected_state_revision: 2,
        action: "finish_invocation",
        invocation_id: "inv-001",
        outputs: [artifact],
      });
      cli("validate", undefined, ["artifacts/design.md", "--references"]);
      assert.equal(
        cli("review-check", {
          stage: "design",
          target: artifact,
          design: null,
          review_cycle_id: "design-cycle-0001",
          mode: "ai",
          source_paths: [],
        }).status,
        "incomplete",
      );
      cli("audit-append", {
        event_key: "isolated",
        event_type: "action.completed",
        actor: "flow",
        run_id: "run-001",
        invocation_id: null,
        occurred_at: f.now(),
        caused_by: [],
        data: { action: "verify", result: "completed", evidence: [] },
      });
      assert.equal(cli("resume-check").state.state_revision, 3);
      assert.ok(cli("validate", undefined, ["audit.md"]).events > 1);
      assert.equal(fs.existsSync(path.join(directory, "node_modules")), false);
      assert.equal(
        fs.existsSync(path.join(directory, "contracts.schema.json")),
        false,
      );
    }
  },
);

fixture(
  "live process exclusion, abrupt process death, and dead-owner reclaim",
  async (x) => {
    const modulePath = path.resolve(".test-runtime/flowctl.cjs");
    const child = spawn(
      process.execPath,
      [
        "-e",
        `const {Store}=require(${JSON.stringify(modulePath)});new Store(${JSON.stringify(x.root)}).locked(async()=>{process.send('locked');await new Promise(resolve=>setTimeout(resolve,60000));});`,
      ],
      { stdio: ["ignore", "pipe", "pipe", "ipc"] },
    );
    await new Promise((resolve, reject) => {
      child.once("message", resolve);
      child.once("error", reject);
    });
    const request = {
      event_key: "after-lock",
      event_type: "action.completed",
      actor: "flow",
      run_id: "run-001",
      invocation_id: null,
      occurred_at: f.now(),
      caused_by: [],
      data: { action: "verify", result: "completed", evidence: [] },
    };
    const waiter = concurrentCli(
      ["--root", x.root, "audit-append", "--request", "-"],
      request,
    );
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.equal(x.store.events()[1].length, 1);
    const closed = new Promise((resolve) => child.once("exit", resolve));
    child.kill("SIGKILL");
    await closed;
    const result = await waiter;
    assert.equal(result.code, 0, result.out + result.err);
    assert.equal(x.store.events()[1].length, 2);
    assert.equal(fs.existsSync(path.join(x.root, ".flowctl.lock")), false);
  },
);

fixture(
  "same publication retried concurrently commits only once",
  async (x) => {
    const request = {
      request_id: "parallel-publish",
      run_id: "run-001",
      target_path: "artifacts/design.md",
      expected_revision: 0,
      expected_sha256: null,
      document: f.render(x.artifact("design"), body("design")),
      change: "初版",
      reason: "検証",
      sections: ["目的"],
      references: [],
    };
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        concurrentCli(["--root", x.root, "publish", "--request", "-"], request),
      ),
    );
    for (const r of results) assert.equal(r.code, 0, r.out + r.err);
    assert.ok(
      results.every(
        (r) =>
          JSON.parse(r.out).result.event_id ===
          JSON.parse(results[0].out).result.event_id,
      ),
    );
    assert.equal(
      x.store.events()[1].filter((e) => e.event_type === "artifact.updated")
        .length,
      1,
    );
  },
);

fixture("CLI distinguishes contract and storage/input failures", (x) => {
  let r = runCli(["--root", x.root, "publish", "--request", "-"], {});
  assert.equal(r.status, 3);
  assert.equal(JSON.parse(r.stdout).code, "contract");
  r = runCli([
    "--root",
    x.root,
    "publish",
    "--request",
    path.join(x.root, "missing.json"),
  ]);
  assert.equal(r.status, 4);
  assert.equal(JSON.parse(r.stdout).code, "storage_or_input");
  const invalidUtf8 = path.join(x.root, "invalid.yml");
  fs.writeFileSync(invalidUtf8, Buffer.from([0xff]));
  r = runCli(["--root", x.root, "publish", "--request", invalidUtf8]);
  assert.equal(r.status, 4);
  assert.equal(JSON.parse(r.stdout).code, "storage_or_input");
});

fixture(
  "Markdown documents all Zod contract and event fields without obsolete schema dependency",
  () => {
    const document = fs.readFileSync(
      ".apm/skills/flow/references/contracts.md",
      "utf8",
    );
    const rows = new Map(
      [
        ...document.matchAll(/^\| ([a-z][a-z0-9_./-]*) \| ([a-z_]+:.+) \|$/gm),
      ].map(([, name, cell]) => [
        name,
        cell
          .split(";")
          .map((field) => field.trim().split(":")[0])
          .sort(),
      ]),
    );
    const expectedRows = [];
    for (const [name, schema] of Object.entries(f.contracts)) {
      if (name === "finding") {
        for (const option of schema.options) {
          const row = "finding/" + option.shape.classification.value;
          expectedRows.push(row);
          assert.deepEqual(
            rows.get(row),
            Object.keys(option.shape).sort(),
            row,
          );
        }
      } else {
        expectedRows.push(name);
        assert.deepEqual(
          rows.get(name),
          Object.keys(schema.shape).sort(),
          name,
        );
      }
    }
    for (const [name, schema] of Object.entries(f.eventData)) {
      expectedRows.push(name);
      assert.deepEqual(rows.get(name), Object.keys(schema.shape).sort(), name);
    }
    assert.deepEqual([...rows.keys()].sort(), expectedRows.sort());
    assert.equal(
      fs.existsSync(".apm/skills/flow/references/contracts.schema.json"),
      false,
    );
  },
);

for (const action of [
  "start_invocation",
  "finish_invocation",
  "fail_invocation",
  "advance",
])
  for (const interruption of ["state_saved", "transition_committed"])
    fixture(
      `recover ${action} audit after ${interruption} without repeating operation`,
      (x) => {
        let args, expectedType;
        const invocation = "interrupted-invocation";
        if (action === "advance") {
          x.writer("design");
          x.review("design");
          x.tr("advance");
          const plan = x.writer("plan");
          x.review("plan_final");
          x.tr("advance");
          x.tr("start_invocation", {
            invocation_id: invocation,
            component: "flow-implement",
            operation: "execute",
            inputs: [plan],
          });
          const [ref] = x.pub(
            "artifacts/implement.md",
            x.implement(plan, "completed", invocation),
          );
          x.tr("finish_invocation", {
            invocation_id: invocation,
            outputs: [ref],
          });
          x.review("implement");
          args = x.deliver();
          expectedType = "flow.completed";
        } else {
          args = {
            invocation_id: invocation,
            component: "flow-design",
            operation: "create",
            inputs: [],
          };
          expectedType = {
            start_invocation: "invocation.started",
            finish_invocation: "invocation.completed",
            fail_invocation: "invocation.failed",
          }[action];
          if (action !== "start_invocation") {
            x.tr("start_invocation", args);
            if (action === "finish_invocation") {
              const [ref] = x.pub(
                "artifacts/design.md",
                x.artifact("design", "ready", [], "create", invocation),
              );
              args = { invocation_id: invocation, outputs: [ref] };
            } else args = { invocation_id: invocation, reason: "実行障害" };
          }
        }
        const request = {
          request_id: "interrupted-transition",
          expected_state_revision: x.store.state().state_revision,
          action,
          ...args,
        };
        const atomic = x.store.atomic.bind(x.store),
          append = x.store.append.bind(x.store);
        if (interruption === "state_saved")
          x.store.atomic = (name, data) => {
            atomic(name, data);
            throw new Error("simulated interruption");
          };
        else
          x.store.append = (type, ...rest) => {
            if (type === expectedType)
              throw new Error("simulated interruption");
            return append(type, ...rest);
          };
        assert.throws(
          () => x.store.transition(request),
          /simulated interruption/,
        );
        x.store.atomic = atomic;
        x.store.append = append;
        const savedState = x.store.state(),
          revision = savedState.state_revision;
        assert.throws(() => x.store.resumeCheck(), f.FlowError);
        assert.throws(
          () =>
            x.tr("block", { reason: "監査未完了", resume_condition: "復旧" }),
          /Unfinished (persistence operation|transition audit)/,
        );
        assert.throws(
          () => x.pub("artifacts/design.md", x.artifact("design")),
          /Unfinished (persistence operation|transition audit)/,
        );
        assert.throws(
          () =>
            x.event("action.started", {
              action: "next",
              detail: "must wait for recovery",
            }),
          f.FlowError,
        );
        if (interruption === "state_saved") x.store.resumeCheck(true);
        else assert.deepEqual(x.store.transition(request), savedState);
        assert.equal(x.store.state().state_revision, revision);
        assert.deepEqual(x.store.state(), savedState);
        const events = x.store.events()[1],
          key =
            request.request_id +
            (action === "advance" ? ":flow-completed" : ":invocation");
        const recorded = events.filter((e) => e.event_key === key);
        assert.equal(recorded.length, 1);
        assert.equal(recorded[0].event_type, expectedType);
        const committed = events.find(
          (e) => e.event_key === request.request_id + ":completed",
        );
        assert.deepEqual(recorded[0].caused_by, [committed.event_id]);
        assert.equal(recorded[0].occurred_at, committed.occurred_at);
        assert.deepEqual(x.store.transition(request), savedState);
        assert.deepEqual(x.store.resumeCheck(true).recovered_events, []);
        assert.equal(x.store.events()[1].length, events.length);
        if (action === "start_invocation") {
          x.tr("fail_invocation", {
            invocation_id: invocation,
            reason: "実行前に停止",
          });
          x.tr("resume", { reason: "再試行", evidence: [] });
          assert.throws(
            () => x.tr("start_invocation", args),
            /Invocation ID already used/,
          );
        }
      },
    );

fixture(
  "replay after supplementary audit was saved does not duplicate it",
  (x) => {
    const append = x.store.append.bind(x.store);
    x.store.append = (type, ...args) => {
      const result = append(type, ...args);
      if (type === "invocation.started")
        throw new Error("interrupted after audit");
      return result;
    };
    const request = {
      request_id: "saved-audit",
      expected_state_revision: 1,
      action: "start_invocation",
      invocation_id: "saved-inv",
      component: "flow-design",
      operation: "create",
      inputs: [],
    };
    assert.throws(() => x.store.transition(request), /interrupted after audit/);
    x.store.append = append;
    const count = x.store.events()[1].length;
    x.store.transition(request);
    x.store.resumeCheck(true);
    assert.equal(x.store.events()[1].length, count);
  },
);

for (const invalid of ["malformed", "contract_failure"])
  for (const reverse of [false, true])
    fixture(
      `contract failure wins over missing source: ${invalid}, reverse=${reverse}`,
      (x) => {
        x.writer("design");
        x.tr("start_review", { stage: "design" });
        const ar = x.store.state().active_review;
        const bad = "reviews/design/cycle-0001/sources/requirements.md",
          missing = "reviews/design/cycle-0001/sources/quality-risk.md";
        if (invalid === "malformed") {
          fs.mkdirSync(path.dirname(x.store.path(bad)), { recursive: true });
          fs.writeFileSync(x.store.path(bad), "invalid source");
        } else
          x.pub(
            bad,
            x.source("requirements", [], {
              kind: "contract",
              reason: "契約不一致",
            }),
          );
        const result = x.store.reviewCheck(
          "design",
          ar.target,
          ar.design,
          ar.review_cycle_id,
          ar.mode,
          reverse ? [missing, bad] : [bad, missing],
        );
        assert.equal(result.status, "incomplete");
        assert.equal(result.failure.kind, "contract");
        const invocation = "contract-review";
        x.tr("start_invocation", {
          invocation_id: invocation,
          component: "flow-design-review",
          operation: "review",
          inputs: [ar.target],
        });
        const [ref] = x.pub(ar.path, {
          ...result,
          schema_version: "flow/phase-review-v2",
          revision: 1,
          mode: ar.mode,
          created_at: f.now(),
        });
        x.tr("finish_invocation", {
          invocation_id: invocation,
          outputs: [ref],
        });
        assert.throws(() => x.tr("retry"), /Only execution failures can retry/);
        assert.throws(
          () =>
            x.tr("set_mode", {
              stage: "design",
              mode: "human",
              reason: "契約不一致",
              origin_event_id: null,
            }),
          /Mode switch limit condition/,
        );
        assert.equal(x.store.state().counters.design.execution_retry, 0);
      },
    );

fixture(
  "isolated sync skill updates Design and Plan without Flow state or sibling skills",
  (x, t) => {
    const design = x.writer("design");
    x.pub("artifacts/plan.md", x.artifact("plan", "ready", [design]));
    fs.unlinkSync(x.store.path("flow-state.yml"));
    const isolated = fs.mkdtempSync(
      path.join(os.tmpdir(), "flow-sync-isolated-"),
    );
    t.after(() => fs.rmSync(isolated, { recursive: true, force: true }));
    fs.cpSync(
      path.resolve(".apm/skills/flow-artifact-sync"),
      path.join(isolated, "sync"),
      { recursive: true },
    );
    const cli = path.join(isolated, "sync/scripts/flowctl.js");
    const call = (command, request) => {
      const result = spawnSync(
        process.execPath,
        [cli, "--root", x.root, command, "--request", "-"],
        {
          input: JSON.stringify(request),
          encoding: "utf8",
          cwd: isolated,
        },
      );
      assert.equal(result.status, 0, result.stdout + result.stderr);
      return JSON.parse(result.stdout).result;
    };
    const started = call("audit-append", {
      event_key: "sync-start",
      event_type: "action.started",
      actor: "flow-artifact-sync",
      run_id: "sync-run",
      invocation_id: null,
      occurred_at: f.now(),
      caused_by: [],
      data: {
        action: "artifact-sync:sync-001",
        detail: "合意した制約変更を反映する",
      },
    });
    for (const artifact of ["design", "plan"]) {
      const old = x.store.document(`artifacts/${artifact}.md`)[2];
      const [feedback] = x.pub(
        `feedback/${artifact}/next`,
        {
          schema_version: "flow/phase-feedback-v2",
          revision: 1,
          phase: artifact,
          target: old,
          operation: "revise",
          created_at: f.now(),
          items: [
            {
              id: "F-sync",
              kind: "change",
              target: "制約",
              instruction: "変更を反映",
              evidence: "合意済み変更",
              completion: "更新される",
            },
          ],
        },
        "phase-feedback",
      );
      const inputs =
        artifact === "plan"
          ? [x.store.document("artifacts/design.md")[2], feedback]
          : [feedback];
      const meta = x.artifact(artifact, "ready", inputs, "revise", "sync-001");
      meta.producer = "flow-artifact-sync";
      meta.feedback_results = [
        { id: "F-sync", result: "applied", location: "制約" },
      ];
      const request = {
        request_id: `sync-${artifact}`,
        run_id: "sync-run",
        target_path: old.path,
        expected_revision: old.revision,
        expected_sha256: old.sha256,
        document: f.render(meta, body(artifact)),
        change: "制約変更を同期",
        reason: "合意済み変更",
        sections: ["制約"],
        references: [feedback.path],
      };
      const result = call("publish", request);
      assert.equal(result.artifact.revision, 2);
      assert.deepEqual(call("publish", request), result);
      const validation = spawnSync(
        process.execPath,
        [cli, "--root", x.root, "validate", old.path, "--references"],
        { encoding: "utf8", cwd: isolated },
      );
      assert.equal(validation.status, 0, validation.stdout + validation.stderr);
    }
    call("audit-append", {
      event_key: "sync-result",
      event_type: "action.completed",
      actor: "flow-artifact-sync",
      run_id: "sync-run",
      invocation_id: null,
      occurred_at: f.now(),
      caused_by: [started.event_id],
      data: {
        action: "artifact-sync:sync-001",
        result: "反映完了",
        evidence: ["artifacts/design.md", "artifacts/plan.md"],
      },
    });
    assert.equal(fs.existsSync(x.store.path("flow-state.yml")), false);
    assert.equal(
      x.store.events()[1].filter((e) => e.event_key === "sync-result").length,
      1,
    );
  },
);

fixture(
  "sync invalidates completed implementation without reopening completed Flow",
  (x) => {
    x.writer("design");
    x.review("design");
    x.tr("advance");
    const plan = x.writer("plan");
    x.review("plan_final");
    x.tr("advance");
    const invocation = randomUUID();
    x.tr("start_invocation", {
      invocation_id: invocation,
      component: "flow-implement",
      operation: "execute",
      inputs: [plan],
    });
    const [old] = x.pub(
      "artifacts/implement.md",
      x.implement(plan, "completed", invocation),
    );
    x.tr("finish_invocation", { invocation_id: invocation, outputs: [old] });
    x.review("implement");
    x.tr("advance", x.deliver());
    const state = fs.readFileSync(x.store.path("flow-state.yml"), "utf8");
    assert.throws(() => x.pub(old.path, x.implement(plan)), /terminal/);
    const meta = x.implement(plan, "blocked", "sync-001");
    meta.producer = "flow-artifact-sync";
    meta.blocker = "Planの変更により再検証が必要";
    assert.throws(() => x.pub(old.path, meta), /invalidate/);
    meta.commit = null;
    delete meta.code;
    delete meta.feedback;
    delete meta.feedback_results;
    meta.tasks.forEach((t) => (t.status = "pending"));
    meta.verifications.forEach((v) => (v.status = "not_run"));
    const [updated] = x.pub(old.path, meta);
    assert.equal(updated.revision, 2);
    assert.equal(
      fs.readFileSync(x.store.path("flow-state.yml"), "utf8"),
      state,
    );
    assert.throws(
      () => x.store.resumeCheck(),
      /digest|stale|changed|mismatch/i,
    );
    assert.ok(x.store.document(old.path)[1].includes("revision 1"));
  },
);

fixture("sync rejects concurrent invocation and initial artifacts", (x) => {
  const meta = x.artifact("design");
  meta.producer = "flow-artifact-sync";
  assert.throws(() => x.pub("artifacts/design.md", meta), /existing artifacts/);
  const design = x.writer("design");
  x.tr("start_review", { stage: "design" });
  x.tr("start_invocation", {
    invocation_id: "active-001",
    component: "flow-design-review",
    operation: "review",
    inputs: [design],
  });
  assert.throws(() => x.pub("artifacts/design.md", meta), /active invocation/);
});

for (const phase of [
  "design",
  "design_review",
  "plan",
  "plan_decision_review",
  "plan_review",
  "implement",
]) {
  fixture(`sync publication is independent of phase ${phase}`, (x) => {
    const design = x.writer("design");
    if (phase === "design_review") x.tr("start_review", { stage: "design" });
    else if (phase !== "design") {
      x.review("design");
      x.tr("advance");
      x.writer(
        "plan",
        phase === "plan_decision_review" ? "needs_input" : "ready",
      );
      if (phase === "plan_decision_review")
        x.tr("start_review", { stage: "plan_decision" });
      if (phase === "plan_review")
        x.tr("start_review", { stage: "plan_final" });
      if (phase === "implement") {
        x.review("plan_final");
        x.tr("advance");
      }
    }
    assert.equal(x.store.state().phase, phase);
    const snapshot = fs.readFileSync(x.store.path("flow-state.yml"), "utf8");
    const feedback = x.feedback("design", "revise", ["制約"]);
    const meta = x.artifact(
      "design",
      "ready",
      [feedback],
      "revise",
      "sync-001",
    );
    meta.producer = "flow-artifact-sync";
    meta.feedback_results = [
      { id: "F-001", result: "applied", location: "制約" },
    ];
    const [updated] = x.pub(design.path, meta);
    assert.equal(updated.revision, 2);
    assert.equal(
      fs.readFileSync(x.store.path("flow-state.yml"), "utf8"),
      snapshot,
    );
    assert.throws(
      () => x.store.resumeCheck(),
      /digest|stale|changed|mismatch/i,
    );
  });
}

function checkpointRepository(x, t) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "flow-checkpoint-repo-"));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  const feature = path.join(repo, "spec", "feature");
  fs.mkdirSync(path.dirname(feature), { recursive: true });
  fs.renameSync(x.root, feature);
  x.root = feature;
  x.store = new f.Store(feature);
  const run = (...args) => {
    const result = spawnSync("git", args, { cwd: repo, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  run("init", "-q");
  run("config", "user.name", "Flow Test");
  run("config", "user.email", "flow@example.invalid");
  fs.writeFileSync(path.join(repo, "app.js"), "initial\n");
  fs.writeFileSync(path.join(repo, "other.txt"), "original\n");
  run("add", "app.js", "other.txt");
  run("commit", "-qm", "Initial repository");
  return { repo, run };
}
function createFixtureCheckpoint(x, id = "before-replan") {
  return f.createCheckpoint(x.store, {
    request_id: id,
    checkpoint_id: id,
    reason: "変更前を保存",
    paths: ["app.js"],
    decision_event_ids: [],
  });
}
function approveFixtureReplan(
  x,
  phase = "plan",
  checkpointId = "before-replan",
) {
  createFixtureCheckpoint(x, checkpointId);
  const checkpoint = x.store
    .events()[1]
    .find((e) => e.event_key === checkpointId + ":checkpoint-completed");
  const prompt = x.event("interaction.presented", {
    interaction_id: "replan-" + checkpointId,
    kind: "replan",
    target: x.store.state().artifacts[phase],
    question_ids: ["R-001"],
    text: "前提を訂正するため、指定範囲で再計画しますか。",
  });
  x.tr("request_replan", {
    prompt_event_id: prompt.event_id,
    target_phase: phase,
    scope: "記録の成立条件と関連Planを訂正",
    reason: "前提の誤り",
    checkpoint_event_id: checkpoint.event_id,
  });
  const response = x.event(
    "interaction.received",
    {
      interaction_id: prompt.data.interaction_id,
      prompt_event_id: prompt.event_id,
      text: "提示した範囲で承認します",
    },
    randomUUID(),
    "human",
  );
  x.tr("begin_replan", {
    response_event_id: response.event_id,
    approval: "approve",
  });
  return response;
}
function synchronizeFixtureArtifact(x, artifact) {
  const current = x.store.document(`artifacts/${artifact}.md`)[2];
  const feedback = x.feedback(artifact, "revise", ["制約"]);
  const inputs =
    artifact === "plan"
      ? [x.store.document("artifacts/design.md")[2], feedback]
      : [feedback];
  const meta = x.artifact(artifact, "ready", inputs, "revise", "sync-replan");
  meta.producer = "flow-artifact-sync";
  meta.feedback_results = [
    { id: "F-001", result: "applied", location: "制約" },
  ];
  return x.pub(current.path, meta)[0];
}

fixture(
  "checkpoint snapshots selected work without changing HEAD, index or unrelated files",
  (x, t) => {
    x.writer("design");
    const { repo, run } = checkpointRepository(x, t);
    fs.writeFileSync(path.join(repo, "app.js"), "updated\n");
    fs.writeFileSync(path.join(repo, "other.txt"), "unrelated staged change\n");
    run("add", "other.txt");
    const journal = "spec/feature/.flow/journal.md";
    run("add", "-f", "--", journal);
    run("commit", "-qm", "Track legacy journal", "--", journal);
    const head = run("rev-parse", "HEAD"),
      index = run("diff", "--cached"),
      request = {
        request_id: "cp-001",
        checkpoint_id: "cp-001",
        reason: "Design区切り",
        paths: ["app.js"],
        decision_event_ids: [],
      };
    const checkpoint = f.createCheckpoint(x.store, request);
    assert.equal(run("rev-parse", "HEAD"), head);
    assert.equal(run("diff", "--cached"), index);
    assert.equal(run("show", checkpoint.commit + ":app.js"), "updated");
    assert.equal(run("show", checkpoint.commit + ":other.txt"), "original");
    assert.equal(
      run("show", checkpoint.commit + ":spec/feature/flow-state.yml"),
      fs.readFileSync(x.store.path("flow-state.yml"), "utf8").trim(),
    );
    assert.equal(
      run("ls-tree", "-r", "--name-only", checkpoint.commit).includes(
        ".flowctl.lock",
      ),
      false,
    );
    assert.equal(
      run("ls-tree", "-r", "--name-only", checkpoint.commit, journal),
      "",
    );
    assert.ok(run("show", checkpoint.commit + ":spec/feature/audit.md"));
    assert.ok(
      fs
        .readFileSync(x.store.path(".flow/journal.md"), "utf8")
        .includes(checkpoint.audit_event_id),
    );
    assert.deepEqual(f.createCheckpoint(x.store, request), checkpoint);
    assert.throws(
      () => f.createCheckpoint(x.store, { ...request, reason: "変更" }),
      /reused/,
    );
    assert.throws(
      () =>
        f.createCheckpoint(x.store, {
          ...request,
          request_id: "escape",
          checkpoint_id: "escape",
          paths: ["../outside"],
        }),
      /Invalid checkpoint path/,
    );
    const restored = f.restoreCheckpoint(x.store, {
      request_id: "restore-001",
      checkpoint_id: "cp-001",
      branch: "replan-copy",
    });
    assert.equal(run("rev-parse", "HEAD"), head);
    assert.equal(run("rev-parse", "refs/heads/replan-copy"), checkpoint.commit);
    assert.deepEqual(
      f.restoreCheckpoint(x.store, {
        request_id: "restore-001",
        checkpoint_id: "cp-001",
        branch: "replan-copy",
      }),
      restored,
    );
  },
);

fixture(
  "completed Flow accepts related audit without changing its state",
  (x) => {
    x.writer("design");
    x.review("design");
    x.tr("advance");
    const plan = x.writer("plan");
    x.review("plan_final");
    x.tr("advance");
    const invocation = randomUUID();
    x.tr("start_invocation", {
      invocation_id: invocation,
      component: "flow-implement",
      operation: "execute",
      inputs: [plan],
    });
    const [implement] = x.pub(
      "artifacts/implement.md",
      x.implement(plan, "completed", invocation),
    );
    x.tr("finish_invocation", {
      invocation_id: invocation,
      outputs: [implement],
    });
    x.review("implement");
    x.tr("advance", x.deliver());
    const before = fs.readFileSync(x.store.path("flow-state.yml"), "utf8");
    x.event(
      "interaction.received",
      {
        interaction_id: "after-completion",
        prompt_event_id: null,
        text: "選定理由を再確認したい",
      },
      "after-completion",
      "human",
    );
    x.event("decision.made", {
      decision: "説明を訂正",
      rule_id: "evidence",
      reason: "根拠を再確認",
      evidence: ["artifacts/design.md"],
      assumptions: [],
    });
    assert.equal(
      fs.readFileSync(x.store.path("flow-state.yml"), "utf8"),
      before,
    );
    assert.equal(x.store.resumeCheck().state.state, "completed");
  },
);

fixture(
  "human approved Design replan after completion invalidates reviews and requires fresh verification",
  (x, t) => {
    x.writer("design");
    x.review("design");
    x.tr("advance");
    const plan = x.writer("plan");
    x.review("plan_final");
    x.tr("advance");
    const invocation = randomUUID();
    x.tr("start_invocation", {
      invocation_id: invocation,
      component: "flow-implement",
      operation: "execute",
      inputs: [plan],
    });
    const [implement] = x.pub(
      "artifacts/implement.md",
      x.implement(plan, "completed", invocation),
    );
    x.tr("finish_invocation", {
      invocation_id: invocation,
      outputs: [implement],
    });
    x.review("implement");
    x.tr("advance", x.deliver());
    checkpointRepository(x, t);
    const counters = structuredClone(x.store.state().counters),
      cycles = structuredClone(x.store.state().cycle_counters);
    approveFixtureReplan(x, "design");
    assert.throws(() => x.tr("advance"), /Resolve replan/);
    const designNew = synchronizeFixtureArtifact(x, "design"),
      planNew = synchronizeFixtureArtifact(x, "plan");
    const meta = x.implement(planNew, "blocked", "sync-replan");
    meta.producer = "flow-artifact-sync";
    meta.blocker = "再検証待ち";
    meta.commit = null;
    delete meta.code;
    delete meta.feedback;
    delete meta.feedback_results;
    meta.tasks.forEach((t) => (t.status = "pending"));
    meta.verifications.forEach((v) => (v.status = "not_run"));
    const [implementNew] = x.pub("artifacts/implement.md", meta);
    assert.match(x.store.resumeCheck().attention, /finish_replan/);
    const updated = x.tr("finish_replan", {
      artifacts: { design: designNew, plan: planNew, implement: implementNew },
    });
    assert.equal(updated.phase, "design");
    assert.deepEqual(updated.counters, counters);
    assert.deepEqual(updated.cycle_counters, cycles);
    assert.deepEqual(updated.reviews, {
      design: null,
      plan_decision: null,
      plan_final: null,
      implement: null,
    });
    x.store.resumeCheck();
    x.review("design");
    x.tr("advance");
    x.review("plan_final");
    x.tr("advance");
    assert.equal(x.store.state().cycle_counters.design, cycles.design + 1);
    assert.equal(
      x.store.state().cycle_counters.plan_final,
      cycles.plan_final + 1,
    );
    assert.throws(() => x.tr("advance"), /requires passed Implement review/);
  },
);

fixture(
  "replan approval cannot use an unrelated response and cancellation restores original state",
  (x, t) => {
    x.writer("design");
    checkpointRepository(x, t);
    createFixtureCheckpoint(x);
    const before = x.store.state(),
      checkpoint = x.store
        .events()[1]
        .find((e) => e.event_type === "checkpoint.completed");
    const prompt = x.event("interaction.presented", {
      interaction_id: "replan-choice",
      kind: "replan",
      target: before.artifacts.design,
      question_ids: ["R-001"],
      text: "Design変更を承認しますか",
    });
    x.tr("request_replan", {
      prompt_event_id: prompt.event_id,
      target_phase: "design",
      scope: "要件訂正",
      reason: "前提変更",
      checkpoint_event_id: checkpoint.event_id,
    });
    assert.throws(
      () => synchronizeFixtureArtifact(x, "design"),
      /awaiting human approval/,
    );
    const other = x.event(
      "interaction.received",
      { interaction_id: "other", prompt_event_id: null, text: "承認" },
      randomUUID(),
      "human",
    );
    assert.throws(
      () =>
        x.tr("begin_replan", {
          response_event_id: other.event_id,
          approval: "approve",
        }),
      /Missing human approval/,
    );
    const rejected = x.event(
      "interaction.received",
      {
        interaction_id: prompt.data.interaction_id,
        prompt_event_id: prompt.event_id,
        text: "今回の変更は見送る",
      },
      randomUUID(),
      "human",
    );
    const cancelled = x.tr("cancel_replan", {
      response_event_id: rejected.event_id,
    });
    assert.equal(cancelled.phase, before.phase);
    assert.equal(cancelled.state, before.state);
    assert.deepEqual(cancelled.artifacts, before.artifacts);
    assert.ok(cancelled.state_revision > before.state_revision);
    x.store.resumeCheck();
  },
);

for (const interruption of ["before-tag", "after-tag"]) {
  fixture(
    `checkpoint recovery ${interruption} inspects Git without silently repeating operations`,
    (x, t) => {
      x.writer("design");
      const { run } = checkpointRepository(x, t);
      const original = x.store.append.bind(x.store);
      x.store.append = (...args) => {
        if (
          interruption === "before-tag" &&
          args[0] === "checkpoint.prepared"
        ) {
          original(...args);
          throw new Error("Interrupted before tag");
        }
        if (interruption === "after-tag" && args[0] === "checkpoint.completed")
          throw new Error("Interrupted after tag");
        return original(...args);
      };
      assert.throws(
        () => createFixtureCheckpoint(x, "interrupted"),
        /Interrupted/,
      );
      x.store.append = original;
      const prepared = x.store
        .events()[1]
        .find((e) => e.event_type === "checkpoint.prepared");
      assert.match(x.store.resumeCheck().attention, /checkpoint-recover/);
      assert.throws(() => x.tr("advance"), /Unfinished checkpoint/);
      if (interruption === "before-tag") {
        assert.throws(
          () =>
            f.recoverCheckpoint(x.store, {
              request_id: "interrupted",
              create_missing_tag: false,
            }),
          /explicit/,
        );
        const checkpoint = f.recoverCheckpoint(x.store, {
          request_id: "interrupted",
          create_missing_tag: true,
        });
        assert.equal(
          run("rev-parse", "refs/tags/" + checkpoint.tag),
          checkpoint.commit,
        );
      } else
        f.recoverCheckpoint(x.store, {
          request_id: "interrupted",
          create_missing_tag: false,
        });
      const count = x.store.events()[1].length;
      f.recoverCheckpoint(x.store, {
        request_id: "interrupted",
        create_missing_tag: false,
      });
      assert.equal(x.store.events()[1].length, count);
      assert.equal(
        x.store
          .events()[1]
          .filter(
            (e) =>
              e.event_type === "checkpoint.completed" &&
              e.caused_by.includes(prepared.event_id),
          ).length,
        1,
      );
      x.store.resumeCheck();
    },
  );
}

fixture(
  "Plan replan cannot register a changed Design or retain old Plan approval",
  (x, t) => {
    x.writer("design");
    x.review("design");
    x.tr("advance");
    x.writer("plan");
    x.review("plan_final");
    x.tr("advance");
    checkpointRepository(x, t);
    approveFixtureReplan(x, "plan");
    const planNew = synchronizeFixtureArtifact(x, "plan");
    const artifacts = { ...x.store.state().artifacts, plan: planNew };
    const result = x.tr("finish_replan", { artifacts });
    assert.equal(result.phase, "plan");
    assert.equal(result.reviews.plan_final, null);
    assert.ok(result.reviews.design);
    assert.throws(() => x.tr("advance"), /No advance/);
    x.store.resumeCheck();
  },
);

fixture(
  "checkpoint CLI runs from the standalone bundled skill and excludes its live lock",
  (x, t) => {
    x.writer("design");
    const { run } = checkpointRepository(x, t);
    const request = {
      request_id: "cli-cp",
      checkpoint_id: "cli-cp",
      reason: "CLI snapshot",
      paths: [],
      decision_event_ids: [],
    };
    const result = spawnSync(
      process.execPath,
      [
        path.resolve(".apm/skills/flow-artifact-sync/scripts/flowctl.js"),
        "--root",
        x.root,
        "checkpoint-create",
        "--request",
        "-",
      ],
      { input: JSON.stringify(request), encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const checkpoint = JSON.parse(result.stdout).result;
    assert.equal(
      run("ls-tree", "-r", "--name-only", checkpoint.commit).includes(
        ".flowctl.lock",
      ),
      false,
    );
    assert.equal(
      run("rev-parse", "refs/tags/" + checkpoint.tag),
      checkpoint.commit,
    );
  },
);

fixture("Plan-only human approval cannot authorize changing Design", (x, t) => {
  x.writer("design");
  x.review("design");
  x.tr("advance");
  x.writer("plan");
  checkpointRepository(x, t);
  approveFixtureReplan(x, "plan");
  const design = synchronizeFixtureArtifact(x, "design"),
    plan = synchronizeFixtureArtifact(x, "plan");
  assert.throws(
    () =>
      x.tr("finish_replan", { artifacts: { design, plan, implement: null } }),
    /Plan replan cannot change Design/,
  );
  assert.equal(x.store.state().phase, "replanning");
});

fixture(
  "pre-replan checkpoint must include the latest state boundary",
  (x, t) => {
    x.writer("design");
    checkpointRepository(x, t);
    createFixtureCheckpoint(x);
    const checkpoint = x.store
      .events()[1]
      .find((e) => e.event_type === "checkpoint.completed");
    x.tr("start_review", { stage: "design" });
    const prompt = x.event("interaction.presented", {
      interaction_id: "stale-checkpoint",
      kind: "replan",
      target: x.store.state().artifacts.design,
      question_ids: ["R-001"],
      text: "再計画しますか",
    });
    assert.throws(
      () =>
        x.tr("request_replan", {
          prompt_event_id: prompt.event_id,
          target_phase: "design",
          scope: "要件訂正",
          reason: "矛盾",
          checkpoint_event_id: checkpoint.event_id,
        }),
      /predates current state/,
    );
  },
);

fixture(
  "監査は事実の履歴と復旧journalを分離し、呼出しや保存の内部処理を表示しない",
  (x) => {
    x.writer("design");
    const view = fs.readFileSync(x.store.path("audit.md"), "utf8");
    const journal = fs.readFileSync(x.store.path(".flow/journal.md"), "utf8");
    assert.match(view, /schema_version: flow\/audit-log-v2/);
    assert.match(view, /— design — 開始/);
    assert.doesNotMatch(
      view,
      /state_revision|sha256|invocation_id|prepared|```yaml/,
    );
    assert.match(journal, /flow.transition_prepared/);
    assert.match(journal, /artifact.update_prepared/);
    assert.equal((view.match(/^## /gm) ?? []).length, 1);
    x.store.syncAudit();
  },
);

fixture(
  "重要な決定・問題・再開と検証結果を発生時刻とフェーズ付きで残す",
  (x) => {
    const decision = x.event("decision.made", {
      decision: "実機検証を保留する",
      rule_id: "verification",
      reason: "接続端末がない",
      evidence: ["artifacts/implement.md"],
      assumptions: ["端末を接続して再検証する"],
    });
    x.tr("block", { reason: "接続端末がない", resume_condition: "端末の接続" });
    x.tr("resume", { reason: "端末を接続した", evidence: [] });
    x.event("action.completed", {
      action: "実機検証",
      result: "保存と再起動の検証に成功",
      evidence: ["artifacts/implement.md"],
    });
    const view = fs.readFileSync(x.store.path("audit.md"), "utf8");
    assert.ok(view.includes(decision.occurred_at));
    assert.match(view, /— design — 決定/);
    assert.match(view, /接続端末がない/);
    assert.match(view, /再開条件：端末の接続/);
    assert.match(view, /— design — 再開/);
    assert.match(view, /保存と再起動の検証に成功/);
    assert.match(view, /artifacts\/implement.md/);
  },
);

fixture(
  "旧履歴を読み取ってもaggregateのレビュー結果を一度だけ表示する",
  (x) => {
    x.writer("design");
    x.review("design");
    // Simulate a pre-migration record; the public audit-append API no longer accepts it.
    x.store.append(
      "review.completed",
      {
        review: x.store.state().reviews.design,
        status: "passed",
      },
      "legacy-review",
    );
    const view = fs.readFileSync(x.store.path("audit.md"), "utf8");
    assert.equal((view.match(/— レビュー結果 /g) ?? []).length, 1);
    assert.match(view, /— design_review — レビュー結果/);
    assert.match(view, /事実：passed/);
    assert.match(view, /reviews\/design\/cycle-0001\/review.md r1/);
  },
);

fixture("view生成の中断は通常の再送で回復し、外部行動を重複記録しない", (x) => {
  const atomic = x.store.atomic.bind(x.store);
  x.store.atomic = (name, data) => {
    if (name === "audit.md") throw new Error("view disk failure");
    atomic(name, data);
  };
  assert.throws(
    () =>
      x.event(
        "action.completed",
        {
          action: "外部操作",
          result: "完了済み",
          evidence: [],
        },
        "view-failure",
      ),
    /view disk failure/,
  );
  x.store.atomic = atomic;
  const count = x.store.events()[1].length;
  x.event(
    "action.completed",
    { action: "外部操作", result: "完了済み", evidence: [] },
    "view-failure",
  );
  assert.equal(x.store.events()[1].length, count);
  assert.equal(
    (
      fs
        .readFileSync(x.store.path("audit.md"), "utf8")
        .match(/事実：完了済み/g) ?? []
    ).length,
    1,
  );
});

fixture("旧監査は明示的に移行し、原本・event ID・stateを保持する", (x) => {
  x.writer("design");
  const journal = x.store.path(".flow/journal.md");
  const original = fs.readFileSync(journal);
  const state = fs.readFileSync(x.store.path("flow-state.yml"));
  const events = x.store.events()[1];
  fs.writeFileSync(x.store.path("audit.md"), original);
  fs.unlinkSync(journal);
  assert.throws(
    () => x.event("action.started", { action: "next", detail: "next" }),
    /audit-migrate/,
  );
  const result = runCli(["--root", x.root, "audit-migrate"]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(fs.readFileSync(journal), original);
  assert.deepEqual(fs.readFileSync(x.store.path("flow-state.yml")), state);
  assert.deepEqual(x.store.events()[1], events);
  const view = fs.readFileSync(x.store.path("audit.md"));
  assert.equal(runCli(["--root", x.root, "audit-migrate"]).status, 0);
  assert.deepEqual(fs.readFileSync(x.store.path("audit.md")), view);
  assert.deepEqual(fs.readFileSync(journal), original);
  x.store.resumeCheck();
});

fixture("旧監査の破損は移行前に検出し、原本を上書きしない", (x) => {
  const journal = x.store.path(".flow/journal.md");
  const original =
    fs.readFileSync(journal, "utf8") + "\n## E-000002 — action.started\n";
  fs.writeFileSync(x.store.path("audit.md"), original);
  fs.unlinkSync(journal);
  assert.throws(() => x.store.migrateAudit(), /Truncated or malformed/);
  assert.equal(fs.existsSync(journal), false);
  assert.equal(fs.readFileSync(x.store.path("audit.md"), "utf8"), original);
});

fixture("移行中断後は保存済み原本から再開する", (x) => {
  const journal = x.store.path(".flow/journal.md");
  const original = fs.readFileSync(journal);
  fs.writeFileSync(x.store.path("audit.md"), original);
  fs.unlinkSync(journal);
  const atomic = x.store.atomic.bind(x.store);
  x.store.atomic = (name, data) => {
    atomic(name, data);
    if (name === ".flow/journal.md") throw new Error("migration interruption");
  };
  assert.throws(() => x.store.migrateAudit(), /migration interruption/);
  x.store.atomic = atomic;
  x.store.migrateAudit();
  assert.deepEqual(fs.readFileSync(journal), original);
  x.store.syncAudit();
});

fixture(
  "viewの欠落・破損は通常操作で自動再生成し、journalの消失は補完しない",
  (x) => {
    const original = fs.readFileSync(x.store.path(".flow/journal.md"));
    fs.unlinkSync(x.store.path("audit.md"));
    x.store.resumeCheck();
    assert.deepEqual(
      fs.readFileSync(x.store.path(".flow/journal.md")),
      original,
    );
    fs.writeFileSync(x.store.path("audit.md"), Buffer.from([0xff]));
    const result = runCli(["--root", x.root, "validate", "audit.md"]);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.deepEqual(
      fs.readFileSync(x.store.path(".flow/journal.md")),
      original,
    );
    fs.writeFileSync(x.store.path("audit.md"), "stale view");
    x.event("action.completed", {
      action: "検証",
      result: "成功",
      evidence: [],
    });
    assert.match(
      fs.readFileSync(x.store.path("audit.md"), "utf8"),
      /事実：成功/,
    );
    fs.unlinkSync(x.store.path(".flow/journal.md"));
    assert.throws(() => x.store.resumeCheck(true), /Missing .flow\/journal.md/);
    assert.throws(() => x.store.migrateAudit(), f.FlowError);
  },
);

fixture("新規review結果・停止・再開を重複イベントとして追加できない", (x) => {
  const count = x.store.events()[1].length;
  for (const [type, data] of [
    ["review.completed", { review: null, status: "passed" }],
    ["flow.blocked", { reason: "停止", resume_condition: "解消" }],
    ["flow.resumed", { reason: "解消", evidence: [] }],
  ])
    assert.throws(() => x.event(type, data), /Legacy event is read-only/);
  assert.equal(x.store.events()[1].length, count);
});

// Project rules are independent sources; evidence must survive aggregation and remain current.
const knowledgeRecord = (location, contents = "開発方針") => ({
  discovery: "対象範囲のAGENTS.mdと参照先を確認",
  completeness: "complete",
  documents: [
    {
      id: "DOC-001",
      location,
      scope: "対象project",
      status: "available",
      sha256: f.digest(contents),
      version: "v1",
      reason: "正本の規約を取得",
    },
  ],
  checks: [
    {
      id: "RULE-001",
      document_ids: ["DOC-001"],
      rule: "互換性を維持する",
      requirement: "required",
      applicability: "公開APIの変更に適用",
      status: "compliant",
      evidence: "対象の受け入れ条件を照合",
      finding_ids: [],
    },
  ],
});
const useKnowledge = (x, record) => {
  const source = x.source.bind(x);
  x.source = (...args) => {
    const meta = source(...args);
    if (args[0] === "project-rules")
      meta.project_knowledge = structuredClone(record);
    return meta;
  };
};
for (const stage of ["design", "plan_decision", "plan_final"])
  fixture(`project-rules is required at ${stage}`, (x) => {
    x.writer("design");
    if (stage !== "design") {
      x.review("design");
      x.tr("advance");
      x.writer("plan", stage === "plan_decision" ? "needs_input" : "ready");
    }
    const result = x.review(stage);
    const ar = x.store.state().active_review;
    const missing = x.store.reviewCheck(
      stage,
      ar.target,
      ar.design,
      ar.review_cycle_id,
      "ai",
      result.source_paths.filter((p) => !p.endsWith("project-rules.md")),
    );
    assert.equal(missing.status, "incomplete");
    assert.equal(missing.failure.kind, "execution");
  });

fixture(
  "project rules coverage preserves evidence and namespaced finding links",
  (x) => {
    const record = knowledgeRecord("https://docs.example.test/design-rules");
    record.checks[0].status = "non_compliant";
    record.checks[0].finding_ids = ["G-001"];
    useKnowledge(x, record);
    x.writer("design");
    const result = x.review("design", [x.gate()]);
    assert.equal(result.status, "changes_required");
    assert.equal(
      result.project_knowledge.documents[0].location,
      record.documents[0].location,
    );
    assert.deepEqual(result.project_knowledge.checks[0].finding_ids, [
      "project-rules:G-001",
    ]);
    const ar = x.store.state().active_review;
    const [meta] = x.store.document(ar.path);
    const tampered = structuredClone(meta);
    tampered.project_knowledge.checks[0].evidence = "根拠を差し替える";
    assert.throws(
      () => x.store.checkDocumentInputs(tampered),
      /Aggregate differs/,
    );
  },
);

fixture(
  "project-rules cannot pass without coverage or with unlinked required problems",
  (x) => {
    x.writer("design");
    x.tr("start_review", { stage: "design" });
    const base = x.source("project-rules");
    delete base.project_knowledge;
    assert.throws(() => f.validateMeta(base), /requires knowledge coverage/);
    const record = knowledgeRecord("https://docs.example.test/rules");
    base.project_knowledge = record;
    for (const status of ["non_compliant", "unverifiable"]) {
      record.checks[0].status = status;
      assert.throws(() => f.validateMeta(base), /needs a gate or failure/);
    }
    record.checks[0].finding_ids = ["missing"];
    assert.throws(() => f.validateMeta(base), /Unknown knowledge finding/);
  },
);

fixture(
  "knowledge coverage validates references, unavailable evidence, and partial evaluation",
  (x) => {
    x.writer("design");
    x.tr("start_review", { stage: "design" });
    const base = x.source("project-rules");
    const record = knowledgeRecord("https://docs.example.test/rules");
    base.project_knowledge = record;
    record.documents.push(structuredClone(record.documents[0]));
    assert.throws(() => f.validateMeta(base), /Duplicate knowledge document/);
    record.documents.pop();
    record.checks[0].document_ids = ["unknown"];
    assert.throws(() => f.validateMeta(base), /knowledge document reference/);
    record.checks[0].document_ids = ["DOC-001"];
    record.documents[0].status = "unavailable";
    record.documents[0].sha256 = null;
    assert.throws(
      () => f.validateMeta(base),
      /Unavailable document cannot establish compliance/,
    );
    record.checks[0].status = "unverifiable";
    record.completeness = "partial";
    base.failure = { kind: "execution", reason: "正本にアクセスできない" };
    base.status = "unable";
    f.validateMeta(base);
    // Even optional criteria cannot hide an unfinished review behind passed.
    record.checks[0].requirement = "recommended";
    base.failure = null;
    base.status = "passed";
    assert.throws(() => f.validateMeta(base), /Partial knowledge review/);
  },
);

for (const mutation of ["changed", "deleted"])
  fixture(
    `passed review cannot advance after local rules are ${mutation}`,
    (x) => {
      const location = path.join(x.root, "project-rules.md");
      fs.writeFileSync(location, "開発方針");
      useKnowledge(x, knowledgeRecord(location));
      x.writer("design");
      assert.equal(x.review("design").status, "passed");
      if (mutation === "changed") fs.writeFileSync(location, "新しい開発方針");
      else fs.unlinkSync(location);
      assert.throws(() => x.tr("advance"), /Aggregate differs/);
      assert.equal(x.store.state().phase, "design_review");
    },
  );

fixture(
  "source publish refuses stale local knowledge but accepts external snapshot references",
  (x) => {
    const location = path.join(x.root, "project-rules.md");
    fs.writeFileSync(location, "変更後");
    x.writer("design");
    x.tr("start_review", { stage: "design" });
    const meta = x.source("project-rules");
    meta.project_knowledge = knowledgeRecord(location, "変更前");
    const sourcePath = "reviews/design/cycle-0001/sources/project-rules.md";
    assert.throws(() => x.pub(sourcePath, meta), /Stale knowledge document/);
    meta.project_knowledge = knowledgeRecord(
      "https://docs.example.test/unreachable-but-snapshotted",
    );
    const [ref] = x.pub(sourcePath, meta);
    assert.equal(
      x.store.document(ref.path)[0].project_knowledge.documents[0].version,
      "v1",
    );
  },
);

fixture("human review retains project knowledge without AI sources", (x) => {
  x.writer("design");
  const response = x.event(
    "interaction.received",
    {
      interaction_id: "knowledge-human-mode",
      prompt_event_id: null,
      text: "humanで評価",
    },
    randomUUID(),
    "human",
  );
  x.tr("set_mode", {
    stage: "design",
    mode: "human",
    reason: "利用者指定",
    origin_event_id: response.event_id,
  });
  const source = x.source.bind(x);
  const record = knowledgeRecord("https://docs.example.test/team-rules");
  x.source = (...args) => ({ ...source(...args), project_knowledge: record });
  const result = x.review("design");
  assert.equal(result.status, "passed");
  assert.equal(result.sources.length, 1);
  assert.match(result.sources[0].path, /human.md$/);
  assert.deepEqual(result.project_knowledge, record);
});

fixture(
  "recommended rule violations remain advisory and permit automatic advance",
  (x) => {
    const record = knowledgeRecord("https://docs.example.test/style-guide");
    record.checks[0].requirement = "recommended";
    record.checks[0].status = "non_compliant";
    record.checks[0].evidence = "推奨に対する今回の合理的な逸脱理由";
    useKnowledge(x, record);
    x.writer("design");
    assert.equal(x.review("design").status, "passed");
    assert.equal(x.tr("advance").phase, "plan");
  },
);

fixture(
  "phase owners persist knowledge in Design Plan and Implement artifacts",
  (x) => {
    const record = knowledgeRecord("https://docs.example.test/project-guide");
    const design = { ...x.artifact("design"), project_knowledge: record };
    const [designRef] = x.pub("artifacts/design.md", design);
    const plan = {
      ...x.artifact("plan", "ready", [designRef]),
      project_knowledge: record,
    };
    const [planRef] = x.pub("artifacts/plan.md", plan);
    const implement = { ...x.implement(planRef), project_knowledge: record };
    x.pub("artifacts/implement.md", implement);
    for (const phase of ["design", "plan", "implement"])
      assert.deepEqual(
        x.store.document(`artifacts/${phase}.md`)[0].project_knowledge,
        record,
      );
  },
);

fixture(
  "phase templates with knowledge sections can be published without corrupting history",
  (x) => {
    let planRef;
    for (const artifact of ["design", "plan", "implement"]) {
      const [, templateBody] = f.markdown(
        fs.readFileSync(
          `.apm/skills/flow/assets/templates/${artifact}.md`,
          "utf8",
        ),
      );
      const meta =
        artifact === "implement"
          ? x.implement(planRef, "in_progress")
          : x.artifact(artifact);
      if (artifact === "implement") meta.commit = null;
      const result = x.store.publish({
        request_id: randomUUID(),
        run_id: "run-001",
        target_path: `artifacts/${artifact}.md`,
        expected_revision: 0,
        expected_sha256: null,
        document: f.render(meta, templateBody),
        change: "テンプレートから作成",
        reason: "知識と変更履歴を保存",
        sections: ["プロジェクト知識"],
        references: [],
      });
      const [, savedBody] = x.store.document(result.artifact.path);
      assert.ok(
        savedBody.indexOf("## プロジェクト知識") <
          savedBody.indexOf("## 変更履歴"),
      );
      assert.match(savedBody, /### revision 1/);
      if (artifact === "plan") planRef = result.artifact;
    }
  },
);

function completedImplementation(x) {
  x.writer("design");
  x.review("design");
  x.tr("advance");
  const plan = x.writer("plan");
  x.review("plan_final");
  x.tr("advance");
  const invocation_id = randomUUID();
  x.tr("start_invocation", {
    invocation_id,
    component: "flow-implement",
    operation: "execute",
    inputs: [plan],
  });
  const [ref] = x.pub(
    "artifacts/implement.md",
    x.implement(plan, "completed", invocation_id),
  );
  x.tr("finish_invocation", { invocation_id, outputs: [ref] });
  return { plan, ref };
}

fixture("Implement review stays open until a saved report and verified PR annotations", (x) => {
  completedImplementation(x);
  x.review("implement");
  assert.throws(() => x.tr("advance"), /Invalid fields for action advance/);
  assert.throws(
    () => x.tr("advance", { delivery_event_id: "unknown" }),
    /requires recorded PR delivery/,
  );
  const checkpoint = x.deliveryCheckpoint();
  const report = x.store.path("artifacts/session-report.html");
  fs.writeFileSync(report, "<!doctype html><p>Uncommitted report</p>\n");
  assert.throws(
    () => x.tr("advance", x.recordDelivery(checkpoint)),
    /PR head lacks the verified session report/,
  );
  x.saveReport();
  assert.throws(
    () => x.tr("advance", x.recordDelivery(checkpoint, "annotations_pending")),
    /Invalid PR delivery evidence/,
  );
  assert.throws(
    () => x.tr("advance", x.recordDelivery(checkpoint, "annotations_posted", [
      "https://github.example.test/team/repo/pull/2#pullrequestreview-4",
    ])),
    /Invalid PR delivery evidence/,
  );
  const delivery = x.recordDelivery(checkpoint, "annotations_posted", [
    "https://github.example.test/team/repo/pull/1#pullrequestreview-4",
  ]);
  fs.appendFileSync(report, "stale");
  assert.throws(() => x.tr("advance", delivery), /stale PR delivery report/);
  assert.equal(x.store.state().phase, "implement_review");
  assert.equal(x.store.events()[1].some((e) => e.event_type === "flow.completed"), false);
  x.git("restore", "--", "flow-spec/feature/artifacts/session-report.html");
  assert.equal(x.tr("advance", delivery).state, "completed");
});

fixture(
  "Implement review fixes code then requires a new cycle before completion",
  (x) => {
    const { plan, ref } = completedImplementation(x);
    x.review("implement", [x.gate()]);
    assert.throws(() => x.tr("advance"), /did not pass/);
    const feedback = x.feedback("implement", "revise", [
      "correctness:G-001",
      "maintainability:G-001",
      "project-rules:G-001",
    ]);
    x.tr("revise", { feedback_path: feedback.path });
    assert.equal(x.store.state().pending_operation, "execute");
    assert.equal(x.store.state().counters.implement.automatic_revision, 1);
    const invocation_id = randomUUID();
    x.tr("start_invocation", {
      invocation_id,
      component: "flow-implement",
      operation: "execute",
      inputs: [plan, feedback],
    });
    fs.writeFileSync(
      path.join(x.repository, "app.js"),
      "export const value = 2;\n",
    );
    x.git("add", ".");
    x.git("commit", "-qm", "correct implementation");
    x.code = f.codeSnapshot(x.root, {
      repository: x.repository,
      base_commit: x.baseCommit,
      head_commit: x.git("rev-parse", "HEAD"),
    });
    const meta = {
      ...x.implement(plan, "completed", invocation_id),
      feedback,
      feedback_results: [
        { id: "F-001", result: "applied", location: "app.js" },
        { id: "F-002", result: "applied", location: "app.js" },
        { id: "F-003", result: "applied", location: "app.js" },
      ],
    };
    const shifted = {
      ...meta,
      code: { ...meta.code, base_commit: meta.code.head_commit },
    };
    assert.throws(() => x.pub(ref.path, shifted), /baseline cannot change/);
    const dropped = { ...meta };
    delete dropped.code;
    assert.throws(() => x.pub(ref.path, dropped), /baseline cannot change/);
    const [updated] = x.pub(ref.path, meta);
    x.tr("finish_invocation", { invocation_id, outputs: [updated] });
    assert.throws(() => x.pub(ref.path, meta), /terminal/);
    x.review("implement", [x.gate()]);
    assert.equal(x.store.state().cycle_counters.implement, 2);
    assert.throws(
      () => x.tr("revise", { feedback_path: feedback.path }),
      /Automatic revision exhausted/,
    );
    x.tr("set_mode", {
      stage: "implement",
      mode: "human",
      reason: "revision limit",
      origin_event_id: null,
    });
    x.review("implement");
    assert.equal(x.tr("advance", x.deliver()).state, "completed");
  },
);

fixture(
  "Implement review refuses dirty, untracked and committed code changes after evaluation",
  (x) => {
    completedImplementation(x);
    x.review("implement");
    const file = path.join(x.repository, "app.js");
    fs.writeFileSync(file, "changed\n");
    assert.throws(() => x.tr("advance"), /Uncommitted code/);
    x.git("add", ".");
    fs.writeFileSync(file, "export const value = 1;\n");
    assert.throws(() => x.tr("advance"), /Uncommitted code/);
    x.git("reset", "--quiet", "HEAD");
    const extra = path.join(x.repository, "new.js");
    fs.writeFileSync(extra, "new\n");
    assert.throws(() => x.tr("advance"), /Uncommitted code/);
    x.git("add", ".");
    x.git("commit", "-qm", "new code after review");
    assert.throws(() => x.tr("advance"), /Code changed/);
  },
);

fixture(
  "Implement review missing sources retries once then switches to human",
  (x) => {
    completedImplementation(x);
    const first = x.review("implement", [], null, true);
    assert.equal(first.status, "incomplete");
    assert.equal(first.failure.kind, "execution");
    x.tr("retry");
    x.review("implement", [], null, true);
    assert.throws(() => x.tr("retry"), /exhausted/);
    x.tr("set_mode", {
      stage: "implement",
      mode: "human",
      reason: "reviewers unavailable",
      origin_event_id: null,
    });
    const result = x.review("implement");
    assert.equal(result.sources.length, 1);
    assert.equal(x.store.state().cycle_counters.implement, 3);
    assert.equal(x.tr("advance", x.deliver()).state, "completed");
  },
);

fixture("Implement human decision cannot bypass approved replanning", (x) => {
  const { ref } = completedImplementation(x);
  x.review("implement", [x.gate(true)]);
  const prompt = x.event("interaction.presented", {
    interaction_id: "upstream-change",
    kind: "review_decision",
    target: ref,
    question_ids: ["correctness:D-001"],
    text: "change Plan",
  });
  assert.throws(
    () =>
      x.tr("wait", {
        kind: "review_decision",
        prompt_event_id: prompt.event_id,
      }),
    /approved replanning/,
  );
  assert.throws(() => x.tr("advance"), /did not pass/);
});

fixture("Implement source binds code snapshot", (x) => {
  completedImplementation(x);
  x.tr("start_review", { stage: "implement" });
  const source = x.source("correctness");
  source.code.tree_sha256 = "0".repeat(64);
  assert.throws(
    () => x.pub("reviews/implement/cycle-0001/sources/correctness.md", source),
    /snapshot mismatch/,
  );
});

fixture(
  "code snapshot allows feature-only commits but detects source and tracked deletion",
  (x) => {
    // Place the feature within the repository to exercise metadata exclusion.
    x.implement(x.artifact("plan"));
    const feature = path.join(x.repository, "flow-spec", "test");
    fs.mkdirSync(feature, { recursive: true });
    const request = {
      repository: x.repository,
      base_commit: x.baseCommit,
      head_commit: x.code.head_commit,
    };
    const before = f.codeSnapshot(feature, request);
    fs.writeFileSync(path.join(feature, "implement.md"), "metadata\n");
    x.git("add", ".");
    x.git("commit", "-qm", "save metadata");
    assert.deepEqual(f.codeSnapshot(feature, request), before);
    fs.unlinkSync(path.join(x.repository, "app.js"));
    assert.throws(() => f.codeSnapshot(feature, request), /Uncommitted/);
    assert.throws(
      () => f.codeSnapshot(x.repository, request),
      /must not be repository root/,
    );
  },
);

const interruptionResult = (overrides = {}) => ({
  summary: "確認完了",
  effect: "continue",
  reason: "現在の作業に影響なし",
  feedback: null,
  target_phase: null,
  knowledge_update: "not_needed",
  document_sync: "not_needed",
  knowledge: null,
  proposals: [],
  unresolved: [],
  evidence: [],
  ...overrides,
});
function enqueueInterruption(
  x,
  id = "I-001",
  kind = "async_feedback",
  parent_id = null,
) {
  const event = x.event(
    "interaction.received",
    { interaction_id: id, prompt_event_id: null, text: "追加の確認" },
    randomUUID(),
    "human",
  );
  x.tr("enqueue_interrupt", {
    interrupt_id: id,
    kind,
    origin_event_ids: [event.event_id],
    reason: "追加指示を確認",
    parent_id,
  });
  return event;
}
function finishInterruption(
  x,
  id = "I-001",
  result = interruptionResult(),
  replan = null,
) {
  x.tr("record_interrupt_result", { interrupt_id: id, result });
  x.tr("present_interrupt", {
    interrupt_id: id,
    text: "確認結果と提案を提示した",
    proposal_ids: result.proposals.map((p) => p.id),
  });
  return x.tr("finish_interrupt", {
    interrupt_id: id,
    reason: "最新成果物と結果を照合",
    replan,
  });
}
for (const stage of ["design", "plan_final"]) {
  fixture(`approved task split survives partial writeback in ${stage}`, (x) => {
    const design = x.writer("design");
    const phase = stage === "design" ? "design" : "plan";
    if (phase === "plan") {
      x.review("design");
      x.tr("advance");
      x.writer("plan");
    }
    const backlog = x.store.path("tasks/backlog.md");
    fs.mkdirSync(path.dirname(backlog), { recursive: true });
    fs.writeFileSync(backlog, "# Backlog\n");
    if (phase === "plan") {
      const source = x.source.bind(x);
      x.source = (id, ...args) => ({
        ...source(id, ...args),
        ...(id === "project-rules"
          ? { project_knowledge: knowledgeRecord(backlog, "# Backlog\n") }
          : {}),
      });
    }
    const review = x.review(
      stage,
      [
        {
          id: "S-001",
          classification: "scope_candidate",
          kind: "task_split",
          decision_refs: [],
          proposal: "互換対応を先行する",
          evidence: "互換性を別に検証できる",
          impact: "後続機能は別PRになる",
          recommendation: "分割を採用する",
        },
      ],
      null,
      false,
      { adoptionIds: f.EXPECTED[stage].map((source) => source + ":S-001") },
    );
    assert.equal(review.status, "passed");
    const ids = review.findings.map((finding) => finding.id);
    const approval = x.interact(
      "scope_candidate",
      phase === "design" ? design : x.store.state().artifacts.plan,
      ids,
    );
    const feedback = x.feedback(phase, "revise", [ids[0]]);
    const answer = {
      response_event_id: approval.event_id,
      feedback_path: feedback.path,
      source_path: null,
      scope_disposition: "adopt",
    };
    assert.throws(() => x.tr("answer", answer), /Verify task split writeback/);
    const enqueue = {
      interrupt_id: "split-1",
      kind: "task_split",
      origin_event_ids: [approval.event_id],
      reason: "分割内容と保存先を承認",
      parent_id: null,
      task_split: {
        candidate_ids: ids,
        destination: "tasks/backlog.md",
        tasks: [
          { id: "followup-1", content: "既存機能に接続する" },
          { id: "followup-2", content: "移行後に旧形式を廃止する" },
        ],
      },
    };
    const unrelated = x.event(
      "interaction.received",
      {
        interaction_id: "another-prompt",
        prompt_event_id: null,
        text: "別件の承認",
      },
      randomUUID(),
      "human",
    );
    assert.throws(
      () =>
        x.tr("enqueue_interrupt", {
          ...enqueue,
          origin_event_ids: [unrelated.event_id],
        }),
      /human approval for the current prompt/,
    );
    x.tr("enqueue_interrupt", enqueue);
    x.tr("begin_interrupt", { interrupt_id: enqueue.interrupt_id });
    const firstReceipt = {
      interrupt_id: enqueue.interrupt_id,
      receipt: {
        task_id: "followup-1",
        reference: "tasks/backlog.md#followup-1",
      },
    };
    fs.appendFileSync(backlog, "\n## followup-1\n既存機能に接続する\n");
    x.tr("record_task_split_progress", firstReceipt);
    assert.throws(() => x.tr("answer", answer), /pending interruption/);
    assert.throws(
      () =>
        x.tr("record_interrupt_result", {
          interrupt_id: enqueue.interrupt_id,
          result: interruptionResult(),
        }),
      /Verify all approved follow-up tasks/,
    );
    x.store = new f.Store(x.root);
    const resumed = x.store.resumeCheck();
    assert.match(resumed.attention, /1\/2 verified/);
    assert.deepEqual(resumed.state.interrupts[0].task_split.saved, [
      firstReceipt.receipt,
    ]);
    assert.throws(
      () => x.tr("record_task_split_progress", firstReceipt),
      /unsaved approved task/,
    );
    fs.appendFileSync(backlog, "\n## followup-2\n移行後に旧形式を廃止する\n");
    x.tr("record_task_split_progress", {
      interrupt_id: enqueue.interrupt_id,
      receipt: {
        task_id: "followup-2",
        reference: "tasks/backlog.md#followup-2",
      },
    });
    finishInterruption(x, enqueue.interrupt_id);
    assert.equal(x.store.state().waiting.kind, "scope_candidate");
    assert.ok(x.store.resumeCheck().attention.includes(approval.event_id));
    assert.match(
      fs.readFileSync(x.store.path("audit.md"), "utf8"),
      /tasks\/backlog\.md#followup-2/,
    );
    x.tr("answer", answer);
    assert.equal(x.store.state().pending_operation, "revise");
    assert.equal(x.store.state().counters[stage].automatic_revision, 0);
  });
}
fixture(
  "interruptions pause at safe boundaries, queue FIFO and preserve writer output",
  (x) => {
    const inv = "writer-before-interrupt";
    x.tr("start_invocation", {
      invocation_id: inv,
      component: "flow-design",
      operation: "create",
      inputs: [],
    });
    const trigger = enqueueInterruption(x);
    enqueueInterruption(x, "I-002");
    assert.throws(
      () => x.tr("begin_interrupt", { interrupt_id: "I-001" }),
      /Finish active/,
    );
    const [design] = x.pub(
      "artifacts/design.md",
      x.artifact("design", "ready", [], "create", inv),
    );
    x.tr("finish_invocation", { invocation_id: inv, outputs: [design] });
    assert.throws(
      () => x.tr("start_review", { stage: "design" }),
      /pending interruption/,
    );
    assert.throws(
      () => x.tr("begin_interrupt", { interrupt_id: "I-002" }),
      /in order/,
    );
    x.tr("begin_interrupt", { interrupt_id: "I-001" });
    const state = x.store.state();
    assert.equal(state.phase, "design");
    assert.equal(state.state, "running");
    assert.throws(() => x.tr("advance"), /pending interruption/);
    assert.throws(
      () => x.pub("artifacts/design.md", x.artifact("design")),
      /active interruption/,
    );
    assert.throws(
      () =>
        x.tr("finish_interrupt", {
          interrupt_id: "I-001",
          reason: "再開",
          replan: null,
        }),
      /Record and present/,
    );
    assert.throws(
      () =>
        x.tr("enqueue_interrupt", {
          interrupt_id: "duplicate",
          kind: "async_feedback",
          origin_event_ids: [trigger.event_id],
          reason: "重複",
          parent_id: null,
        }),
      /already registered/,
    );
    finishInterruption(x);
    x.tr("begin_interrupt", { interrupt_id: "I-002" });
    const done = finishInterruption(x, "I-002");
    assert.deepEqual(done.artifacts, state.artifacts);
    assert.deepEqual(done.counters, state.counters);
    x.tr("start_review", { stage: "design" });
  },
);
fixture(
  "interruptions preserve question waits and require a recorded presentation",
  (x) => {
    const design = x.writer("design", "needs_input");
    x.interact("writer_question", design, ["Q-001"]);
    const waiting = x.store.state().waiting;
    enqueueInterruption(x);
    x.tr("begin_interrupt", { interrupt_id: "I-001" });
    x.tr("record_interrupt_result", {
      interrupt_id: "I-001",
      result: interruptionResult(),
    });
    assert.throws(
      () =>
        x.tr("finish_interrupt", {
          interrupt_id: "I-001",
          reason: "再開",
          replan: null,
        }),
      /Record and present/,
    );
    finishInterruption(x);
    assert.equal(x.store.state().state, "waiting_for_input");
    assert.deepEqual(x.store.state().waiting, waiting);
  },
);
fixture(
  "knowledge proposals pause normal work until every human decision and adopted update",
  (x) => {
    enqueueInterruption(x, "K-001", "project_knowledge");
    x.tr("begin_interrupt", { interrupt_id: "K-001" });
    const knowledge = {
      discovery: "projectの規約を確認",
      completeness: "complete",
      documents: [],
      checks: [],
    };
    finishInterruption(
      x,
      "K-001",
      interruptionResult({
        knowledge,
        knowledge_update: "needed",
        proposals: [
          {
            id: "P-001",
            location: "docs/rules.md",
            change: "検証結果を明記する",
            reason: "今後の作業にも適用",
            disposition: "pending",
            response_event_id: null,
          },
          {
            id: "P-002",
            location: "AGENTS.md",
            change: "規約の参照を追加する",
            reason: "次回も参照できるようにする",
            disposition: "pending",
            response_event_id: null,
          },
        ],
      }),
    );
    const start = () =>
      x.tr("start_invocation", {
        invocation_id: "ordinary",
        component: "flow-design",
        operation: "create",
        inputs: [],
      });
    assert.throws(start, /Wait for human decisions/);
    assert.throws(
      () => x.pub("artifacts/design.md", x.artifact("design")),
      /Wait for human decisions/,
    );
    assert.match(x.store.resumeCheck().attention, /K-001: P-001, P-002/);
    const response = x.event(
      "interaction.received",
      {
        interaction_id: "interrupt:K-001:P-001",
        prompt_event_id: null,
        text: "この内容を規約へ反映して",
      },
      randomUUID(),
      "human",
    );
    const args = {
      interrupt_id: "K-001",
      proposal_id: "P-001",
      disposition: "adopt",
      response_event_id: response.event_id,
      followup_id: "K-002",
    };
    x.tr("decide_interrupt_proposal", args);
    assert.throws(() => x.tr("decide_interrupt_proposal", args), /not pending/);
    assert.equal(x.store.state().interrupts[1].operation, "update");
    assert.match(x.store.resumeCheck().attention, /K-001: P-002$/);
    assert.throws(start, /Wait for human decisions/);
    assert.throws(
      () => x.tr("begin_interrupt", { interrupt_id: "K-002" }),
      /Wait for human decisions/,
    );
    const exclusion = x.event(
      "interaction.received",
      {
        interaction_id: "interrupt:K-001:P-002",
        prompt_event_id: null,
        text: "この提案は見送る",
      },
      randomUUID(),
      "human",
    );
    x.tr("decide_interrupt_proposal", {
      interrupt_id: "K-001",
      proposal_id: "P-002",
      disposition: "exclude",
      response_event_id: exclusion.event_id,
      followup_id: null,
    });
    assert.throws(start, /Handle pending interruption/);
    x.tr("begin_interrupt", { interrupt_id: "K-002" });
    finishInterruption(
      x,
      "K-002",
      interruptionResult({ knowledge, knowledge_update: "updated" }),
    );
    start();
    assert.equal(x.store.state().active_invocation.invocation_id, "ordinary");
  },
);
fixture(
  "async feedback revises current phase without consuming review retries",
  (x) => {
    x.writer("design");
    x.review("design");
    const counters = x.store.state().counters;
    enqueueInterruption(x);
    x.tr("begin_interrupt", { interrupt_id: "I-001" });
    const feedback = x.feedback("design", "revise", ["要件"]);
    const updated = finishInterruption(
      x,
      "I-001",
      interruptionResult({ effect: "revise", feedback }),
    );
    assert.equal(updated.phase, "design");
    assert.equal(updated.pending_operation, "revise");
    assert.equal(updated.active_review, null);
    assert.deepEqual(updated.counters, counters);
    assert.deepEqual(updated.pending_feedback, feedback);
  },
);
fixture(
  "interruption result cannot resume using stale artifacts or local knowledge",
  (x) => {
    x.writer("design");
    enqueueInterruption(x);
    x.tr("begin_interrupt", { interrupt_id: "I-001" });
    x.tr("record_interrupt_result", {
      interrupt_id: "I-001",
      result: interruptionResult(),
    });
    x.tr("present_interrupt", {
      interrupt_id: "I-001",
      text: "確認結果",
      proposal_ids: [],
    });
    fs.appendFileSync(x.store.path("artifacts/design.md"), "\n外部変更\n");
    assert.throws(
      () =>
        x.tr("finish_interrupt", {
          interrupt_id: "I-001",
          reason: "再開",
          replan: null,
        }),
      /Stale|digest|changed/i,
    );
    assert.match(x.store.resumeCheck().attention, /I-001/);
  },
);
fixture(
  "interruptions hand off to approved replanning and cancellation keeps new events",
  (x, t) => {
    x.writer("design");
    checkpointRepository(x, t);
    enqueueInterruption(x);
    x.tr("begin_interrupt", { interrupt_id: "I-001" });
    x.tr("record_interrupt_result", {
      interrupt_id: "I-001",
      result: interruptionResult({ effect: "replan", target_phase: "design" }),
    });
    x.tr("present_interrupt", {
      interrupt_id: "I-001",
      text: "Design変更の承認が必要",
      proposal_ids: [],
    });
    createFixtureCheckpoint(x);
    const cp = x.store
      .events()[1]
      .find((e) => e.event_key === "before-replan:checkpoint-completed");
    const prompt = x.event("interaction.presented", {
      interaction_id: "replan-interruption",
      kind: "replan",
      target: x.store.state().artifacts.design,
      question_ids: ["R-001"],
      text: "Designの範囲変更を承認しますか",
    });
    x.tr("finish_interrupt", {
      interrupt_id: "I-001",
      reason: "上流変更が必要",
      replan: {
        prompt_event_id: prompt.event_id,
        target_phase: "design",
        scope: "要件を更新",
        reason: "追加要求",
        checkpoint_event_id: cp.event_id,
      },
    });
    assert.equal(x.store.state().phase, "replanning");
    enqueueInterruption(x, "I-002");
    assert.throws(
      () => x.tr("begin_interrupt", { interrupt_id: "I-002" }),
      /Resolve replan/,
    );
    const response = x.event(
      "interaction.received",
      {
        interaction_id: prompt.data.interaction_id,
        prompt_event_id: prompt.event_id,
        text: "見送る",
      },
      randomUUID(),
      "human",
    );
    x.tr("cancel_replan", { response_event_id: response.event_id });
    assert.equal(x.store.state().interrupts[0].status, "completed");
    assert.equal(x.store.state().interrupts[1].status, "queued");
    x.tr("begin_interrupt", { interrupt_id: "I-002" });
  },
);
fixture(
  "interruption recording recovers without repeating handler work and appears in audit",
  (x) => {
    enqueueInterruption(x);
    x.tr("begin_interrupt", { interrupt_id: "I-001" });
    const request = {
      request_id: "interrupt-result",
      expected_state_revision: x.store.state().state_revision,
      action: "record_interrupt_result",
      interrupt_id: "I-001",
      result: interruptionResult(),
    };
    const atomic = x.store.atomic.bind(x.store);
    x.store.atomic = (name, data) => {
      atomic(name, data);
      throw new Error("simulated interruption");
    };
    assert.throws(() => x.store.transition(request), /simulated interruption/);
    x.store.atomic = atomic;
    x.store.resumeCheck(true);
    assert.equal(x.store.state().interrupts[0].status, "result_ready");
    assert.match(
      x.store.resumeCheck().attention,
      /do not repeat external updates/,
    );
    x.tr("present_interrupt", {
      interrupt_id: "I-001",
      text: "確認済みの結果を提示",
      proposal_ids: [],
    });
    x.tr("finish_interrupt", {
      interrupt_id: "I-001",
      reason: "照合して再開",
      replan: null,
    });
    const audit = fs.readFileSync(x.store.path("audit.md"), "utf8");
    for (const label of [
      "割り込み受付",
      "割り込み開始",
      "割り込み結果",
      "割り込み終了",
    ])
      assert.match(audit, new RegExp(label));
  },
);
fixture(
  "legacy states remain unchanged on read and completed Flow handles interruptions",
  (x) => {
    assert.equal(x.store.state().interrupts, undefined);
    const before = fs.readFileSync(x.store.path("flow-state.yml"), "utf8");
    x.store.resumeCheck();
    assert.equal(
      fs.readFileSync(x.store.path("flow-state.yml"), "utf8"),
      before,
    );
    completedImplementation(x);
    x.review("implement");
    x.tr("advance", x.deliver());
    enqueueInterruption(x);
    x.tr("begin_interrupt", { interrupt_id: "I-001" });
    finishInterruption(x);
    assert.equal(x.store.state().phase, "completed");
    assert.equal(x.store.state().state, "completed");
  },
);

fixture(
  "interruption results invalidate old presentations and verify result document freshness",
  (x) => {
    const doc = x.store.path("rule.md");
    fs.writeFileSync(doc, "current rule");
    const knowledge = {
      discovery: "規約を確認",
      completeness: "complete",
      documents: [
        {
          id: "DOC-1",
          location: doc,
          scope: "current",
          status: "available",
          sha256: f.digest(fs.readFileSync(doc)),
          version: null,
          reason: "確認済み",
        },
      ],
      checks: [],
    };
    enqueueInterruption(x, "K-001", "project_knowledge");
    x.tr("begin_interrupt", { interrupt_id: "K-001" });
    const result = interruptionResult({
      knowledge,
      proposals: [
        {
          id: "P-001",
          location: doc,
          change: "追加候補",
          reason: "根拠",
          disposition: "pending",
          response_event_id: null,
        },
      ],
    });
    x.tr("record_interrupt_result", { interrupt_id: "K-001", result });
    assert.throws(
      () =>
        x.tr("present_interrupt", {
          interrupt_id: "K-001",
          text: "提案を省略",
          proposal_ids: [],
        }),
      /all interruption proposals/,
    );
    x.tr("present_interrupt", {
      interrupt_id: "K-001",
      text: "P-001を提案",
      proposal_ids: ["P-001"],
    });
    x.tr("record_interrupt_result", { interrupt_id: "K-001", result });
    assert.equal(x.store.state().interrupts[0].presentation, null);
    x.tr("present_interrupt", {
      interrupt_id: "K-001",
      text: "P-001を再提示",
      proposal_ids: ["P-001"],
    });
    fs.writeFileSync(doc, "changed after result");
    assert.throws(
      () =>
        x.tr("finish_interrupt", {
          interrupt_id: "K-001",
          reason: "再開",
          replan: null,
        }),
      /Stale knowledge document/,
    );
  },
);
fixture(
  "knowledge assessment cannot update documents and proposal decisions require matching human responses",
  (x) => {
    const knowledge = {
      discovery: "確認済み",
      completeness: "complete",
      documents: [],
      checks: [],
    };
    enqueueInterruption(x, "K-001", "project_knowledge");
    x.tr("begin_interrupt", { interrupt_id: "K-001" });
    assert.throws(
      () =>
        x.tr("record_interrupt_result", {
          interrupt_id: "K-001",
          result: interruptionResult({ knowledge, document_sync: "updated" }),
        }),
      /cannot claim adopted updates/,
    );
    finishInterruption(
      x,
      "K-001",
      interruptionResult({
        knowledge,
        proposals: [
          {
            id: "P-001",
            location: "docs/rules.md",
            change: "明記",
            reason: "繰り返し使う",
            disposition: "pending",
            response_event_id: null,
          },
        ],
      }),
    );
    const wrong = x.event(
      "interaction.received",
      { interaction_id: "another-topic", prompt_event_id: null, text: "はい" },
      randomUUID(),
      "human",
    );
    assert.throws(
      () =>
        x.tr("decide_interrupt_proposal", {
          interrupt_id: "K-001",
          proposal_id: "P-001",
          disposition: "adopt",
          response_event_id: wrong.event_id,
          followup_id: "K-002",
        }),
      /human response for this proposal/,
    );
    const response = x.event(
      "interaction.received",
      {
        interaction_id: "interrupt:K-001:P-001",
        prompt_event_id: null,
        text: "見送る",
      },
      randomUUID(),
      "human",
    );
    x.tr("decide_interrupt_proposal", {
      interrupt_id: "K-001",
      proposal_id: "P-001",
      disposition: "exclude",
      response_event_id: response.event_id,
      followup_id: null,
    });
    assert.equal(x.store.state().interrupts.length, 1);
  },
);

fixture(
  "interrupt regression: historical review does not prevent resumption after normal revision",
  (x) => {
    x.writer("design");
    x.review("design", [x.gate()]);
    const historicalReview = x.store.state().reviews.design;
    const feedback = x.feedback("design", "revise", ["requirements:G-001"]);
    x.tr("revise", { feedback_path: feedback.path });
    const meta = x.artifact("design", "ready", [feedback], "revise");
    meta.feedback_results = [
      { id: "F-001", result: "applied", location: "要件" },
    ];
    x.writer("design", "ready", "revise", [feedback], meta);
    enqueueInterruption(x);
    x.tr("begin_interrupt", { interrupt_id: "I-001" });
    finishInterruption(x);
    assert.deepEqual(x.store.state().reviews.design, historicalReview);
    assert.equal(x.store.state().phase, "design");
    // A new review is still required; the old pass/failure cannot authorize advance.
    assert.throws(() => x.tr("advance"), /No advance/);
    x.review("design");
    x.tr("advance");
    assert.equal(x.store.state().phase, "plan");
  },
);

fixture(
  "interrupt regression: accepted feedback finishes before queued interruption starts",
  (x) => {
    x.writer("design");
    x.review("design", [x.gate()]);
    const pending = x.feedback("design", "revise", ["requirements:G-001"]);
    x.tr("revise", { feedback_path: pending.path });
    const counters = x.store.state().counters;
    enqueueInterruption(x);
    assert.throws(
      () => x.tr("begin_interrupt", { interrupt_id: "I-001" }),
      /Consume pending feedback/,
    );
    assert.match(x.store.resumeCheck().attention, /Complete pending feedback/);
    assert.throws(
      () => x.tr("start_review", { stage: "design" }),
      /pending interruption/,
    );
    const meta = x.artifact("design", "ready", [pending], "revise");
    meta.feedback_results = [
      { id: "F-001", result: "applied", location: "要件" },
    ];
    x.writer("design", "ready", "revise", [pending], meta);
    assert.equal(x.store.state().pending_feedback, null);
    const current = x.store.state().artifacts.design;
    x.tr("begin_interrupt", { interrupt_id: "I-001" });
    const extra = x.feedback("design", "revise", ["追加指示"]);
    const resumed = finishInterruption(
      x,
      "I-001",
      interruptionResult({ effect: "revise", feedback: extra }),
    );
    assert.deepEqual(resumed.pending_feedback, extra);
    assert.deepEqual(x.store.document(extra.path)[0].target, current);
    assert.deepEqual(resumed.counters, counters);
    const next = x.artifact("design", "ready", [extra], "revise");
    next.feedback_results = [
      { id: "F-001", result: "applied", location: "追加要件" },
    ];
    x.writer("design", "ready", "revise", [extra], next);
    assert.equal(x.store.document(pending.path)[0].target.revision, 1);
    assert.equal(x.store.state().artifacts.design.revision, 3);
  },
);

fixture(
  "interrupt regression: pending answers can resume after a failed invocation without starting unrelated work",
  (x) => {
    const design = x.writer("design", "needs_input");
    const response = x.interact("writer_question", design, ["Q-001"]);
    const pending = x.feedback("design", "respond");
    x.tr("answer", {
      response_event_id: response.event_id,
      feedback_path: pending.path,
      source_path: null,
      scope_disposition: null,
    });
    enqueueInterruption(x);
    assert.throws(
      () => x.tr("begin_interrupt", { interrupt_id: "I-001" }),
      /Consume pending feedback/,
    );
    assert.throws(
      () =>
        x.tr("start_invocation", {
          invocation_id: "wrong",
          component: "flow-design",
          operation: "revise",
          inputs: [pending],
        }),
      /Wrong operation/,
    );
    x.tr("start_invocation", {
      invocation_id: "failed-response",
      component: "flow-design",
      operation: "respond",
      inputs: [pending],
    });
    x.tr("fail_invocation", {
      invocation_id: "failed-response",
      reason: "保存前の実行障害",
    });
    x.tr("resume", {
      reason: "保存がないことを確認して再開",
      evidence: [pending],
    });
    const meta = x.artifact("design", "ready", [pending], "respond");
    meta.feedback_results = [
      { id: "F-001", result: "applied", location: "回答" },
    ];
    meta.questions = [{ ...question(), status: "resolved", answer: "A" }];
    x.writer("design", "ready", "respond", [pending], meta);
    x.tr("begin_interrupt", { interrupt_id: "I-001" });
    finishInterruption(x);
    assert.equal(x.store.state().pending_feedback, null);
    assert.equal(
      x.store.document("artifacts/design.md")[0].questions[0].answer,
      "A",
    );
  },
);

fixture(
  "interrupt regression: original explicit authorization schedules one update without another human event",
  (x) => {
    const original = x.event(
      "interaction.received",
      {
        interaction_id: "original-request",
        prompt_event_id: null,
        text: "今後は検証結果を明記する方針で、docs/rules.mdへ反映して",
      },
      "original-approval",
      "human",
    );
    x.tr("enqueue_interrupt", {
      interrupt_id: "K-001",
      kind: "project_knowledge",
      origin_event_ids: [original.event_id],
      reason: "既存の明示承認を確認",
      parent_id: null,
    });
    x.tr("begin_interrupt", { interrupt_id: "K-001" });
    const proposal = {
      id: "P-001",
      location: "docs/rules.md",
      change: "検証結果を明記する",
      reason: "利用者が恒久化を明示",
      disposition: "pending",
      response_event_id: null,
    };
    const knowledge = {
      discovery: "更新先を確認",
      completeness: "complete",
      documents: [],
      checks: [],
    };
    finishInterruption(
      x,
      "K-001",
      interruptionResult({
        knowledge,
        knowledge_update: "needed",
        proposals: [proposal],
      }),
    );
    const args = {
      interrupt_id: "K-001",
      proposal_id: "P-001",
      disposition: "adopt",
      response_event_id: original.event_id,
      followup_id: "U-001",
      approved_scope: { location: proposal.location, change: proposal.change },
    };
    assert.throws(
      () =>
        x.tr("decide_interrupt_proposal", {
          ...args,
          approved_scope: { ...args.approved_scope, change: "承認範囲外" },
        }),
      /match proposal scope and origin/,
    );
    const unrelated = x.event(
      "interaction.received",
      {
        interaction_id: "unrelated",
        prompt_event_id: null,
        text: "別の質問への回答",
      },
      randomUUID(),
      "human",
    );
    assert.throws(
      () =>
        x.tr("decide_interrupt_proposal", {
          ...args,
          response_event_id: unrelated.event_id,
        }),
      /match proposal scope and origin/,
    );
    const request = {
      request_id: "reuse-original-approval",
      expected_state_revision: x.store.state().state_revision,
      action: "decide_interrupt_proposal",
      ...args,
    };
    const state = x.store.transition(request);
    assert.deepEqual(x.store.transition(request), state);
    assert.equal(state.interrupts.length, 2);
    assert.equal(state.interrupts[1].operation, "update");
    assert.deepEqual(state.interrupts[1].origin_event_ids, [original.event_id]);
    assert.equal(
      x.store
        .events()[1]
        .filter(
          (e) =>
            e.event_type === "interaction.received" &&
            e.event_key === "original-approval",
        ).length,
      1,
    );
    x.tr("begin_interrupt", { interrupt_id: "U-001" });
    finishInterruption(
      x,
      "U-001",
      interruptionResult({ knowledge, knowledge_update: "updated" }),
    );
  },
);

for (const effect of ["continue", "revise", "replan", "block"]) {
  fixture(
    `interrupt regression: ${effect} rechecks result knowledge before changing state`,
    (x) => {
      x.writer("design");
      enqueueInterruption(x);
      x.tr("begin_interrupt", { interrupt_id: "I-001" });
      const location = x.store.path("rules.md");
      fs.writeFileSync(location, "old rule");
      const knowledge = {
        discovery: "根拠文書を確認",
        completeness: "complete",
        documents: [
          {
            id: "DOC-1",
            location,
            scope: "規約",
            status: "available",
            sha256: f.digest(fs.readFileSync(location)),
            version: null,
            reason: "確認済み",
          },
        ],
        checks: [],
      };
      const feedback =
        effect === "revise"
          ? x.feedback("design", "revise", ["規約反映"])
          : null;
      const result = interruptionResult({
        effect,
        feedback,
        target_phase: effect === "replan" ? "design" : null,
        knowledge,
      });
      x.tr("record_interrupt_result", { interrupt_id: "I-001", result });
      x.tr("present_interrupt", {
        interrupt_id: "I-001",
        text: "結果と根拠を提示",
        proposal_ids: [],
      });
      const before = fs.readFileSync(x.store.path("flow-state.yml"), "utf8");
      fs.writeFileSync(location, "changed rule");
      assert.throws(
        () =>
          x.tr("finish_interrupt", {
            interrupt_id: "I-001",
            reason: "復帰判断",
            replan: null,
          }),
        /Stale knowledge document/,
      );
      assert.equal(
        fs.readFileSync(x.store.path("flow-state.yml"), "utf8"),
        before,
      );
      if (effect !== "replan") {
        knowledge.documents[0].sha256 = f.digest(fs.readFileSync(location));
        finishInterruption(x, "I-001", { ...result, knowledge });
        assert.equal(x.store.state().interrupts[0].status, "completed");
      }
    },
  );
}

fixture(
  "interrupt regression: superseded pending feedback can stop and enter approved replanning",
  (x, t) => {
    x.writer("design");
    x.review("design", [x.gate()]);
    const pending = x.feedback("design", "revise", ["requirements:G-001"]);
    x.tr("revise", { feedback_path: pending.path });
    checkpointRepository(x, t);
    enqueueInterruption(x);
    x.tr("block", {
      reason: "追加指示で既存の修正を停止",
      resume_condition: "修正範囲の再承認",
    });
    assert.deepEqual(x.store.state().pending_feedback, pending);
    approveFixtureReplan(x, "design");
    assert.equal(x.store.state().phase, "replanning");
    assert.equal(x.store.state().replan.approved, true);
    assert.equal(x.store.state().interrupts[0].status, "queued");
  },
);

fixture(
  "interrupt regression: current review still rejects changed rule documents",
  (x) => {
    const location = x.store.path("current-rules.md");
    fs.writeFileSync(location, "current rules");
    const coverage = {
      discovery: "適用ルールを確認",
      completeness: "complete",
      documents: [
        {
          id: "DOC-1",
          location,
          scope: "規約",
          status: "available",
          sha256: f.digest(fs.readFileSync(location)),
          version: null,
          reason: "取得済み",
        },
      ],
      checks: [],
    };
    const source = x.source.bind(x);
    x.source = (...args) => {
      const meta = source(...args);
      if (meta.source_id === "project-rules") meta.project_knowledge = coverage;
      return meta;
    };
    x.writer("design");
    x.review("design");
    enqueueInterruption(x);
    x.tr("begin_interrupt", { interrupt_id: "I-001" });
    x.tr("record_interrupt_result", {
      interrupt_id: "I-001",
      result: interruptionResult(),
    });
    x.tr("present_interrupt", {
      interrupt_id: "I-001",
      text: "変更不要",
      proposal_ids: [],
    });
    fs.writeFileSync(location, "changed current rules");
    assert.throws(
      () =>
        x.tr("finish_interrupt", {
          interrupt_id: "I-001",
          reason: "確認",
          replan: null,
        }),
      /Aggregate differs|Stale knowledge/,
    );
  },
);
