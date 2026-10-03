const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 1200 } });
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', err => errors.push('PAGEERROR: ' + err.message));
  page.on('dialog', async (d) => { await d.accept(); });

  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle' });

  // Seed a project + a published IQC template with a Dimensional (Measurement)
  // checkpoint already configured (Nominal 40, Tolerance 0.5, Unit mm),
  // plus a BOM linking a component to it — skip the slow UI setup and focus
  // verification on: (a) builder fields round-trip, (b) execution auto Pass/Fail.
  await page.evaluate(() => {
    const uid = 'seed-user';
    const now = new Date().toISOString();
    localStorage.setItem('qc_automate_users', JSON.stringify([{
      id: uid, name: 'Checkpoint Tester', email: 'cptest@example.com', avatar: '',
      role: 'QC Inspector', status: 'Active', permissions: []
    }]));
    localStorage.setItem('qc_automate_credentials', JSON.stringify([{
      userId: uid, email: 'cptest@example.com', password: 'x'
    }]));
    localStorage.setItem('qc_automate_projects', JSON.stringify([{
      id: 'proj-1', name: 'G Gaiter', division: 'Medical', version: 'V1.0',
      status: 'Pending', progress: 0, deadline: '2026-12-31', team: [], assigneeIds: [uid],
      createdBy: uid, createdAt: now
    }]));
    localStorage.setItem('qc_automate_templates', JSON.stringify([{
      id: 'tmpl-1', name: 'MS Section Check', category: 'General', description: '',
      items: [
        {
          id: 'chk1', label: 'Width', type: 'Measurement', required: true, kind: 'SubCheckpoint',
          checkType: 'Dimensional Inspection', referenceSpec: '40 mm',
          nominalValue: 40, tolerance: 0.5, unit: 'mm', allowRemarks: true, order: 0,
        },
      ],
      status: 'Published', versions: [],
      createdBy: uid, createdAt: now, updatedAt: now, moduleType: 'IQC',
      revision: 'Rev 00', revisionNumber: 0,
    }]));
    localStorage.setItem('qc_automate_boms', JSON.stringify([
      {
        id: 'bom-1', projectId: 'proj-1', projectName: 'G Gaiter',
        revision: 'Rev 00', revisionNumber: 0,
        components: [{ id: 'c1', name: 'MS Section', itemCode: 'ICMD M231', uom: 'MTR', templateId: 'tmpl-1', order: 0 }],
        status: 'Published', createdBy: uid, createdAt: now, updatedAt: now,
      },
    ]));
  });

  await page.reload({ waitUntil: 'networkidle' });
  await page.fill('input[placeholder="you@company.com"]', 'cptest@example.com');
  await page.fill('input[placeholder="••••••••••••"]', 'x');
  await page.click('button:has-text("Sign In")');
  await page.waitForTimeout(1000);

  // --- Part 1: verify builder shows the seeded dimensional fields on reopen ---
  // Templates are locked once Published, so re-opening shows the LOCKED view
  // for Draft-vs-Published distinction; use a fresh unpublished copy instead
  // by creating a NEW template via the UI with the same config, to exercise
  // the actual editable builder fields end-to-end.
  await page.click('text=Inspection Templates');
  await page.waitForTimeout(600);
  await page.click('button:has-text("New Template")');
  await page.waitForTimeout(300);
  await page.click('button:has-text("IQC (Incoming)")');
  await page.waitForTimeout(300);
  await page.fill('input[placeholder="e.g. UPS Incoming Check"]', 'Dimensional Test Template');
  await page.click('button:has-text("Add Checkpoint")');
  await page.waitForTimeout(200);
  await page.fill('input[placeholder="Checkpoint name (e.g. Width)"]', 'Width');
  await page.selectOption('select >> nth=1', { label: 'Numeric Measurement' }); // 2nd select = response type (1st = project)
  await page.waitForTimeout(300);

  const nominalVisible = await page.locator('label:has-text("Nominal Value")').isVisible().catch(() => false);
  const toleranceVisible = await page.locator('label:has-text("Tolerance")').isVisible().catch(() => false);
  console.log('NOMINAL_TOLERANCE_FIELDS_SHOWN_FOR_MEASUREMENT:', nominalVisible && toleranceVisible);

  await page.fill('input[placeholder="e.g. 40"]', '40');
  await page.fill('input[placeholder="if applicable"]', '0.5');
  await page.fill('input[placeholder="e.g. mm"]', 'mm');

  // Open Configure panel
  await page.click('button[title="Configure"]');
  await page.waitForTimeout(300);
  const refSpecVisible = await page.locator('text=Reference / Specification').isVisible().catch(() => false);
  const remarksToggleVisible = await page.locator('text=/Remarks: (On|Off)/').isVisible().catch(() => false);
  const photoEvidenceVisible = await page.locator('text=Photo Evidence').isVisible().catch(() => false);
  const requireRemarksVisible = await page.locator('text=If Marked Fail').isVisible().catch(() => false);
  console.log('REFERENCE_SPEC_FIELD_SHOWN:', refSpecVisible);
  console.log('REMARKS_TOGGLE_SHOWN:', remarksToggleVisible);
  console.log('PHOTO_EVIDENCE_OPTIONS_SHOWN:', photoEvidenceVisible);
  console.log('REQUIRE_REMARKS_ON_FAIL_SHOWN_FOR_MEASUREMENT:', requireRemarksVisible);

  await page.fill('input[placeholder*="40 mm"]', '40 mm');
  const mandatoryOnFailBtn = page.locator('button:has-text("Mandatory on Fail")');
  console.log('MANDATORY_ON_FAIL_OPTION_EXISTS:', await mandatoryOnFailBtn.isVisible().catch(() => false));
  await mandatoryOnFailBtn.click();
  await page.waitForTimeout(200);

  await page.screenshot({ path: 'c:\\QC_PR2\\checkpoint_config_builder.png', fullPage: true });

  await page.click('button:has-text("Publish")');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'c:\\QC_PR2\\diag_after_publish.png', fullPage: true });
  console.log('URL_AFTER_PUBLISH:', page.url());

  // --- Part 2: execution-side auto Pass/Fail ---
  const backArrowCount = await page.locator('svg.lucide-arrow-left').count();
  console.log('BACK_ARROW_COUNT:', backArrowCount);
  await page.locator('svg.lucide-arrow-left').first().click().catch((e) => console.log('BACK_ARROW_CLICK_ERR:', e.message));
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'c:\\QC_PR2\\diag_after_back.png', fullPage: true });

  const createInspMatches = await page.locator('text=Create Inspection').count();
  console.log('CREATE_INSPECTION_MATCHES:', createInspMatches);
  await page.click('text=Create Inspection');
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'c:\\QC_PR2\\diag_after_create_click.png', fullPage: true });

  await page.fill('input[type="date"]', '2026-10-15');
  await page.fill('input[placeholder="e.g. 2894"]', '3001');
  const selCount = await page.locator('select').count();
  console.log('SELECT_COUNT:', selCount);
  await page.selectOption('select >> nth=0', { index: 1 });
  await page.waitForTimeout(500);
  const continueBtn = page.getByRole('button', { name: 'Continue' });
  console.log('CONTINUE_DISABLED:', await continueBtn.isDisabled());
  await continueBtn.click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'c:\\QC_PR2\\diag_after_continue.png', fullPage: true });

  const icmdCount = await page.locator('text=ICMD M231').count();
  console.log('ICMD_COUNT:', icmdCount);
  await page.click('text=ICMD M231');
  await page.waitForTimeout(300);
  const startBtn = page.getByRole('button', { name: 'Start IQC' });
  console.log('START_BTN_COUNT:', await startBtn.count());
  console.log('START_BTN_DISABLED:', await startBtn.isDisabled().catch(e => 'ERR:' + e.message));
  await page.screenshot({ path: 'c:\\QC_PR2\\diag_before_start.png', fullPage: true });
  await startBtn.click();
  await page.waitForTimeout(800);

  // Target the Measured Value input specifically — scoped to the checkpoint
  // card (labeled "Width"), not the Quantity Disposition "Received Qty"
  // field above it, which is also type="number".
  const widthCard = page.locator('div', { has: page.locator('h4:has-text("Width")') }).last();
  const measurementInput = widthCard.locator('input[type="number"]').first();

  // Enter a WITHIN-tolerance value (39.8, nominal 40 ± 0.5)
  await measurementInput.fill('39.8');
  await page.waitForTimeout(400);
  const passResultVisible = await widthCard.locator('text=PASS').isVisible().catch(() => false);
  console.log('WITHIN_TOLERANCE_SHOWS_PASS:', passResultVisible);

  // Now enter an OUT-of-tolerance value (45)
  await measurementInput.fill('45');
  await page.waitForTimeout(400);
  const failResultVisible = await widthCard.locator('text=FAIL').isVisible().catch(() => false);
  const failedBadgeVisible = await widthCard.locator('text=Failed').isVisible().catch(() => false);
  console.log('OUT_OF_TOLERANCE_SHOWS_FAIL:', failResultVisible);
  console.log('FAILED_BADGE_SHOWN:', failedBadgeVisible);

  const statsFailCount = await page.locator('text=/^1$/').count(); // loose check, just confirm stats updated
  await page.screenshot({ path: 'c:\\QC_PR2\\checkpoint_config_execution.png', fullPage: true });

  console.log('CONSOLE_ERRORS:', JSON.stringify(errors));
  await browser.close();
})();
