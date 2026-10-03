const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 1200 } });
  page.on('console', msg => { if (msg.type() === 'error') console.log('CONSOLE ERROR:', msg.text()); });
  page.on('pageerror', err => console.log('PAGEERROR:', err.message));
  page.on('dialog', async (d) => { await d.accept(); });

  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle' });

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

  // Go straight to Create Inspection via sidebar
  const createInspectionLinks = await page.locator('text=Create Inspection').count();
  console.log('CREATE_INSPECTION_MATCHES:', createInspectionLinks);
  await page.locator('text=Create Inspection').first().click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'c:\\QC_PR2\\diag_1_create_screen.png', fullPage: true });

  await page.fill('input[type="date"]', '2026-10-15');
  await page.fill('input[placeholder="e.g. 2894"]', '3001');

  const selectCount = await page.locator('select').count();
  console.log('SELECT_COUNT:', selectCount);
  for (let i = 0; i < selectCount; i++) {
    const opts = await page.locator('select').nth(i).locator('option').allTextContents();
    console.log('SELECT', i, 'OPTIONS:', JSON.stringify(opts));
  }

  await page.selectOption('select >> nth=0', { index: 1 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'c:\\QC_PR2\\diag_2_after_project_select.png', fullPage: true });

  const selectCount2 = await page.locator('select').count();
  for (let i = 0; i < selectCount2; i++) {
    const val = await page.locator('select').nth(i).inputValue();
    console.log('SELECT', i, 'VALUE AFTER PROJECT PICK:', val);
  }

  const continueBtn = page.getByRole('button', { name: 'Continue' });
  console.log('CONTINUE_DISABLED:', await continueBtn.isDisabled());

  await continueBtn.click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'c:\\QC_PR2\\diag_3_after_continue.png', fullPage: true });

  const icmdMatches = await page.locator('text=ICMD M231').count();
  console.log('ICMD_MATCHES:', icmdMatches);

  await page.locator('text=ICMD M231').first().click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'c:\\QC_PR2\\diag_4_after_component_click.png', fullPage: true });

  const startBtn = page.getByRole('button', { name: 'Start IQC' });
  console.log('START_BTN_COUNT:', await startBtn.count());
  console.log('START_BTN_DISABLED:', await startBtn.isDisabled().catch(e => 'ERR:' + e.message));

  await browser.close();
})();
