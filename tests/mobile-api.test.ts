/**
 * Backend API & RBAC Integration Test Suite for Android Mobile Companion
 * Starts against running server at http://127.0.0.1:4000
 */

const BASE = process.env.API_BASE_URL || 'http://127.0.0.1:4000';

let passed = 0;
let failed = 0;

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}

async function test(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    console.log(`  ✅ ${name}`);
    passed++;
  } catch (err) {
    console.log(`  ❌ ${name} -> ${err instanceof Error ? err.message : String(err)}`);
    failed++;
  }
}

async function api(
  method: string,
  path: string,
  token?: string,
  body?: unknown
): Promise<{ status: number; data: any }> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

async function run() {
  console.log('\n🧪 Running Mobile Companion Backend API & RBAC Tests...\n');

  let applicantToken = '';
  let approverToken = '';
  let uploadedAttachment: any = null;
  let draftPrId = '';
  let submittedPrId = '';

  await test('Health endpoint responds OK', async () => {
    const r = await api('GET', '/api/health');
    assert(r.status === 200 && r.data.status === 'ok', `Unexpected health: ${JSON.stringify(r)}`);
  });

  await test('Protected endpoints reject unauthenticated requests (401)', async () => {
    const r = await api('GET', '/api/dashboard');
    assert(r.status === 401, `Expected 401, got ${r.status}`);
  });

  await test('All web system accounts can log in on mobile with role-scoped permissions', async () => {
    const accounts: Array<{ email: string; role: string; canApprovePr: boolean; canAccessWithdrawal: boolean }> = [
      { email: 'applicant2@triforcegs.com.ph', role: 'Applicant/Requestor', canApprovePr: false, canAccessWithdrawal: true },
      { email: 'applicant3@triforcegs.com.ph', role: 'Applicant/Requestor', canApprovePr: false, canAccessWithdrawal: true },
      { email: 'po.approver@triforcegs.com.ph', role: 'PO Approver', canApprovePr: false, canAccessWithdrawal: false },
      { email: 'warehouse@triforcegs.com.ph', role: 'Warehouse Manager', canApprovePr: false, canAccessWithdrawal: true },
      { email: 'purchaser@triforcegs.com.ph', role: 'Purchaser', canApprovePr: false, canAccessWithdrawal: false },
      { email: 'admin@triforcegs.com.ph', role: 'Admin', canApprovePr: true, canAccessWithdrawal: true },
      { email: 'admin2@triforcegs.com.ph', role: 'Admin', canApprovePr: true, canAccessWithdrawal: true },
    ];
    for (const acc of accounts) {
      const r = await api('POST', '/api/auth/login', undefined, {
        email: acc.email,
        password: '1234',
        client: 'mobile',
      });
      assert(r.status === 200 && Boolean(r.data.token), `Expected 200 for ${acc.email}, got ${r.status}`);
      assert(r.data.user.role === acc.role, `Expected ${acc.role} for ${acc.email}, got ${r.data.user.role}`);
      assert(r.data.permissions.canApprovePr === acc.canApprovePr, `canApprovePr mismatch for ${acc.email}`);
      assert(r.data.permissions.canAccessWithdrawal === acc.canAccessWithdrawal, `canAccessWithdrawal mismatch for ${acc.email}`);
    }
  });

  await test('Applicant/Requestor logs in successfully on mobile', async () => {
    const r = await api('POST', '/api/auth/login', undefined, {
      email: 'applicant@triforcegs.com.ph',
      password: '1234',
      client: 'mobile',
    });
    assert(r.status === 200 && Boolean(r.data.token), 'Expected 200 + token');
    assert(r.data.user.role === 'Applicant/Requestor', 'Expected Applicant role');
    assert(r.data.permissions.canApprovePr === false, 'Applicant cannot approve PR');
    assert(r.data.permissions.canViewPo === false, 'Applicant cannot view PO (matches web ROLE_MODULES)');
    assert(r.data.permissions.canViewLogs === false, 'Applicant cannot view Logs (matches web ROLE_MODULES)');
    assert(r.data.permissions.canAccessWithdrawal === true, 'Applicant can access Withdrawal');
    applicantToken = r.data.token;
  });

  await test('Applicant/Requestor data isolation hides other applicants PRs and blocks PO & Logs (403)', async () => {
    const prs = await api('GET', '/api/prs', applicantToken);
    assert(prs.status === 200, 'PR list ok');
    assert(
      prs.data.prs.every((p: any) => p.applicant === 'Engr. John Doe'),
      'Applicant must only see own PRs (not Maria Santos draft)'
    );
    const otherPr = await api('GET', '/api/prs/pr-3', applicantToken);
    assert(otherPr.status === 403, `Expected 403 viewing another applicant PR, got ${otherPr.status}`);

    const poBlocked = await api('GET', '/api/pos', applicantToken);
    assert(poBlocked.status === 403, `Expected 403 for Applicant PO access, got ${poBlocked.status}`);

    const logsBlocked = await api('GET', '/api/logs', applicantToken);
    assert(logsBlocked.status === 403, `Expected 403 for Applicant Logs access, got ${logsBlocked.status}`);
  });

  await test('REQ Approver logs in successfully on mobile', async () => {
    const r = await api('POST', '/api/auth/login', undefined, {
      email: 'req.approver@triforcegs.com.ph',
      password: '1234',
      client: 'mobile',
    });
    assert(r.status === 200 && Boolean(r.data.token), 'Expected 200 + token');
    assert(r.data.user.role === 'REQ Approver', 'Expected REQ Approver role');
    assert(r.data.permissions.canApprovePr === true, 'REQ Approver can approve PR');
    assert(r.data.permissions.canApprovePo === false, 'REQ Approver cannot approve PO');
    assert(r.data.permissions.canAccessWithdrawal === false, 'REQ Approver cannot access Withdrawal');
    approverToken = r.data.token;
  });

  await test('Role-adaptive Dashboards return tailored metrics for Applicant & REQ Approver', async () => {
    const d1 = await api('GET', '/api/dashboard?project=PROJ-TWRB', applicantToken);
    assert(d1.status === 200 && d1.data.role === 'Applicant/Requestor', 'Applicant dashboard ok');
    assert(typeof d1.data.metrics.totalPrs === 'number', 'Has totalPrs');

    const d2 = await api('GET', '/api/dashboard?project=PROJ-TWRB', approverToken);
    assert(d2.status === 200 && d2.data.role === 'REQ Approver', 'Approver dashboard ok');
    assert(typeof d2.data.metrics.pendingApproval === 'number', 'Has pendingApproval');
  });

  await test('BOQ edit endpoints BLOCK Applicant (403) and ALLOW REQ Approver', async () => {
    const blocked = await api('POST', '/api/boq/items', applicantToken, {
      projectCode: 'PROJ-TWRB',
      itemCode: 'MAT-TEST-01',
      description: 'Unauthorized item',
    });
    assert(blocked.status === 403, `Expected 403 for Applicant BOQ edit, got ${blocked.status}`);

    const ok = await api('POST', '/api/boq/items', approverToken, {
      projectCode: 'PROJ-TWRB',
      itemCode: 'MAT-VLV-99',
      description: 'Gate Valve 100mm PN16',
      boqUom: 'PC/s',
      boqQty: 5,
      pqtoUom: 'PC/s',
      pqtoQty: 5,
      assignedLocation: 'Zone A - Pump Room',
    });
    assert(ok.status === 201 && ok.data.item.itemCode === 'MAT-VLV-99', `Expected 201, got ${ok.status}`);
  });

  await test('Attachment upload validates file type and stores valid PDF', async () => {
    const bad = await api('POST', '/api/attachments', applicantToken, {
      fileName: 'malware.exe',
      base64Data: Buffer.from('MZ').toString('base64'),
    });
    assert(bad.status === 400, `Expected 400 for .exe, got ${bad.status}`);

    const good = await api('POST', '/api/attachments', applicantToken, {
      fileName: 'Supporting_Spec.pdf',
      base64Data: Buffer.from('%PDF-1.4 sample content').toString('base64'),
      mimeType: 'application/pdf',
    });
    assert(good.status === 201 && good.data.attachment.id, `Expected 201, got ${good.status}`);
    uploadedAttachment = good.data.attachment;
  });

  await test('PR validation blocks over-ordering beyond PQTO remaining balance', async () => {
    const over = await api('POST', '/api/prs', applicantToken, {
      pqtoNo: 'PQTO-2026-001',
      refDocNo: 'REF-OVER-01',
      jobNo: 'JOB-2026-884',
      asDraft: false,
      attachments: [uploadedAttachment],
      items: [
        {
          itemCode: 'MAT-PIP-100-40',
          description: 'B.I. Pipe Sch-40, Seamless - 100mm',
          uom: 'PC/s',
          requestedQty: 999,
          assignedLocation: 'Zone A',
          isNewItem: false,
        },
      ],
    });
    assert(over.status === 400 && String(over.data.error).includes('Blocked'), `Expected PQTO block, got ${JSON.stringify(over)}`);
  });

  await test('Applicant saves Draft PR, edits it, and submits it for Approval', async () => {
    const draft = await api('POST', '/api/prs', applicantToken, {
      pqtoNo: 'PQTO-2026-001',
      refDocNo: '',
      jobNo: 'JOB-2026-884',
      asDraft: true,
      attachments: [],
      items: [
        {
          itemCode: 'MAT-PIP-100-40',
          description: 'B.I. Pipe Sch-40, Seamless - 100mm',
          uom: 'PC/s',
          requestedQty: 2,
          assignedLocation: 'Zone A - Pump Room',
          isNewItem: false,
        },
      ],
    });
    assert(draft.status === 201 && draft.data.pr.status === 'Draft', `Expected Draft PR, got ${JSON.stringify(draft)}`);
    draftPrId = draft.data.pr.id;

    const submitted = await api('PUT', `/api/prs/${draftPrId}`, applicantToken, {
      refDocNo: 'REF-MOB-001',
      jobNo: 'JOB-2026-884',
      spName: 'SP-MECH-ALPHA',
      asDraft: false,
      attachments: [uploadedAttachment],
      items: draft.data.pr.items,
    });
    assert(submitted.status === 200 && submitted.data.pr.status === 'Pending Approval', `Expected Pending Approval, got ${JSON.stringify(submitted)}`);
    submittedPrId = submitted.data.pr.id;

    // Duplicate Ref Doc No. must be rejected (matches web PrModule.tsx)
    const dupRef = await api('POST', '/api/prs', applicantToken, {
      pqtoNo: 'PQTO-2026-001',
      refDocNo: 'REF-MOB-001',
      jobNo: 'JOB-2026-884',
      asDraft: true,
      attachments: [],
      items: draft.data.pr.items,
    });
    assert(dupRef.status === 400 && String(dupRef.data.error).includes('Duplicate Reference Document No.'), `Expected duplicate ref block, got ${JSON.stringify(dupRef)}`);
  });

  await test('Applicant CANNOT approve or reject PR (403)', async () => {
    const r1 = await api('POST', `/api/prs/${submittedPrId}/approve`, applicantToken);
    assert(r1.status === 403, `Expected 403 approve by Applicant, got ${r1.status}`);
    const r2 = await api('POST', `/api/prs/${submittedPrId}/reject`, applicantToken, { comments: 'hack' });
    assert(r2.status === 403, `Expected 403 reject by Applicant, got ${r2.status}`);
  });

  await test('REQ Approver rejection requires mandatory reason (400 if empty), then returns PR to Applicant', async () => {
    const empty = await api('POST', `/api/prs/${submittedPrId}/reject`, approverToken, { comments: '   ' });
    assert(empty.status === 400, `Expected 400 empty reject reason, got ${empty.status}`);

    const rejected = await api('POST', `/api/prs/${submittedPrId}/reject`, approverToken, {
      comments: 'Please attach updated isometric drawing.',
    });
    assert(
      rejected.status === 200 && rejected.data.pr.status === 'Returned to Applicant',
      `Expected Returned to Applicant, got ${JSON.stringify(rejected)}`
    );
  });

  await test('Applicant edits Returned PR, resubmits, and REQ Approver approves (duplicate approval blocked 409)', async () => {
    const resubmit = await api('PUT', `/api/prs/${submittedPrId}`, applicantToken, {
      refDocNo: 'REF-MOB-001-REV2',
      jobNo: 'JOB-2026-884',
      spName: 'SP-MECH-ALPHA',
      asDraft: false,
      attachments: [uploadedAttachment],
      items: [
        {
          itemCode: 'MAT-PIP-100-40',
          description: 'B.I. Pipe Sch-40, Seamless - 100mm',
          uom: 'PC/s',
          requestedQty: 2,
          assignedLocation: 'Zone A - Pump Room',
          isNewItem: false,
        },
      ],
    });
    assert(resubmit.status === 200 && resubmit.data.pr.status === 'Pending Approval', 'Resubmit ok');

    const approved = await api('POST', `/api/prs/${submittedPrId}/approve`, approverToken);
    assert(approved.status === 200 && approved.data.pr.status === 'Approved', 'Approve ok');

    const dup = await api('POST', `/api/prs/${submittedPrId}/approve`, approverToken);
    assert(dup.status === 409, `Expected 409 duplicate approval, got ${dup.status}`);
  });

  await test('Material Withdrawal: Applicant allowed (no negative stock), REQ Approver blocked (403)', async () => {
    const blocked = await api('GET', '/api/withdrawals', approverToken);
    assert(blocked.status === 403, `Expected 403 for REQ Approver withdrawals, got ${blocked.status}`);

    const wd = await api('POST', '/api/withdrawals', applicantToken, {
      stockId: 'stk-1',
      requestedQty: 2,
      requestedBy: 'Spoofed Name',
      jobNo: 'JOB-2026-884',
      attachments: [uploadedAttachment],
    });
    assert(
      wd.status === 201 &&
        wd.data.withdrawal.status === 'Pending Approval' &&
        wd.data.withdrawal.requestedBy === 'Engr. John Doe',
      `Expected Pending Approval locked to Engr. John Doe, got ${JSON.stringify(wd)}`
    );
    assert(wd.data.stockItem.availableStock >= 0, 'Stock never negative');

    // Warehouse Manager logs in and approves & issues the pending withdrawal
    const whLogin = await api('POST', '/api/auth/login', undefined, {
      email: 'warehouse@triforcegs.com.ph',
      password: '1234',
      client: 'mobile',
    });
    assert(whLogin.status === 200 && whLogin.data.permissions.canApproveWithdrawal === true, 'Warehouse Manager login ok');

    const issued = await api('POST', `/api/withdrawals/${wd.data.withdrawal.id}/approve`, whLogin.data.token);
    assert(
      issued.status === 200 && issued.data.withdrawal.status === 'With Stock',
      `Expected With Stock after Warehouse approval, got ${JSON.stringify(issued)}`
    );
  });

  await test('PO, End-to-End Tracking, Logs, and Notifications return real role-scoped backend data', async () => {
    const pos = await api('GET', '/api/pos', approverToken);
    assert(pos.status === 200 && pos.data.pos.length > 0, 'REQ Approver POs loaded');

    const trk = await api('GET', '/api/tracking', applicantToken);
    assert(trk.status === 200 && trk.data.chains.length > 0 && trk.data.chains[0].steps.length === 6, '6-stage tracking loaded');
    assert(trk.data.chains.every((c: any) => c.applicant === 'Engr. John Doe'), 'Applicant tracking isolated');

    const logs = await api('GET', '/api/logs', approverToken);
    assert(logs.status === 200 && !logs.data.allowedModules.includes('WITHDRAWAL'), 'REQ Approver logs scoped');

    const notifs = await api('GET', '/api/notifications', applicantToken);
    assert(notifs.status === 200 && notifs.data.notifications.length > 0, 'Applicant own notifications loaded');
  });

  await test('Max Pending Requests limit (3) blocks 4th Pending PR submission while still allowing Draft', async () => {
    const prsRes = await api('GET', '/api/prs', applicantToken);
    assert(prsRes.status === 200 && prsRes.data.maxPendingRequests === 3, 'maxPendingRequests is 3');
    const existingPending: number = prsRes.data.pendingRequestCount;
    const needed = Math.max(0, 3 - existingPending);

    for (let i = 0; i < needed; i++) {
      const sub = await api('POST', '/api/prs', applicantToken, {
        pqtoNo: 'PQTO-2026-001',
        refDocNo: `REF-LIMIT-FILL-${i + 1}`,
        jobNo: 'JOB-2026-884',
        asDraft: false,
        attachments: [uploadedAttachment],
        items: [
          {
            itemCode: 'MAT-PIP-080-40',
            description: 'B.I. Pipe Sch-40, Seamless - 80mm',
            uom: 'PC/s',
            requestedQty: 1,
            assignedLocation: 'Zone B',
            isNewItem: false,
          },
        ],
      });
      assert(sub.status === 201 && sub.data.pr.status === 'Pending Approval', `Fill pending #${i + 1} failed: ${JSON.stringify(sub)}`);
    }

    // Now at 3 pending — 4th non-draft submission MUST be blocked with 400
    const blocked = await api('POST', '/api/prs', applicantToken, {
      pqtoNo: 'PQTO-2026-001',
      refDocNo: 'REF-LIMIT-BLOCKED-4',
      jobNo: 'JOB-2026-884',
      asDraft: false,
      attachments: [uploadedAttachment],
      items: [
        {
          itemCode: 'MAT-PIP-080-40',
          description: 'B.I. Pipe Sch-40, Seamless - 80mm',
          uom: 'PC/s',
          requestedQty: 1,
          assignedLocation: 'Zone B',
          isNewItem: false,
        },
      ],
    });
    assert(
      blocked.status === 400 && String(blocked.data.error).includes('Limit reached'),
      `Expected Limit reached 400, got ${JSON.stringify(blocked)}`
    );

    // Saving as Draft must still be allowed even when at the pending limit
    const draftOk = await api('POST', '/api/prs', applicantToken, {
      pqtoNo: 'PQTO-2026-001',
      refDocNo: 'REF-LIMIT-DRAFT-OK',
      jobNo: 'JOB-2026-884',
      asDraft: true,
      attachments: [],
      items: [
        {
          itemCode: 'MAT-PIP-080-40',
          description: 'B.I. Pipe Sch-40, Seamless - 80mm',
          uom: 'PC/s',
          requestedQty: 1,
          assignedLocation: 'Zone B',
          isNewItem: false,
        },
      ],
    });
    assert(draftOk.status === 201 && draftOk.data.pr.status === 'Draft', `Expected Draft allowed, got ${JSON.stringify(draftOk)}`);
  });

  await test('Logout revokes token immediately (401 on subsequent request)', async () => {
    const out = await api('POST', '/api/auth/logout', applicantToken);
    assert(out.status === 200, 'Logout ok');
    const after = await api('GET', '/api/auth/me', applicantToken);
    assert(after.status === 401, `Expected 401 after logout, got ${after.status}`);
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
