const assert = require('node:assert/strict');
const path = require('node:path');
const { harness, text, all, deferred, settle } = require('./test-performance-screens.cjs');

function expand(node) {
  if (!node || typeof node !== 'object') return node;
  if (Array.isArray(node)) return node.map(expand);
  if (typeof node.type === 'function') {
    return expand(node.type(node.props || {}));
  }
  const kids = node.props && node.props.children;
  if (kids !== undefined) {
    return { ...node, props: { ...node.props, children: expand(kids) } };
  }
  return node;
}

const GRADE7_SAMPLE_LIBRARY = {
  class_id: 'class-g7',
  class_name: 'Grade 7 - Rizal',
  grade_level: 7,
  subject: 'Mathematics',
  terms: [
    { term_number: 1, label: 'First Term', module_count: 2 },
    { term_number: 2, label: 'Second Term', module_count: 1 },
    { term_number: 3, label: 'Third Term', module_count: 1 },
  ],
  total_modules: 4,
  read_modules: 0,
  pdf_available_modules: 1,
  modules: [
    {
      package_id: 'deped-g7-t1-polygons',
      module_id: 'mod-poly',
      deped_code: 'MAT7-T1-MG-W1',
      title: 'Polygons (5, 6, 8, and 10 Sides)',
      topic: 'Polygons (5, 6, 8, and 10 Sides)',
      competency: 'Draw and describe regular and irregular polygons.',
      slot_number: 1,
      sinag_grade: 7,
      sinag_term: 1,
      term_label: 'First Term',
      week_start: 1,
      week_end: 1,
      week_label: 'Week 1',
      competency_order: 1,
      related_module_order: 1,
      domain: 'Measurement and Geometry',
      placement_status: 'matched',
      placement_review_note: '',
      material_label: 'Unified Supplementary Learning Material',
      attribution: {
        original_title: 'CO_Q3_Mathematics 7_Module 4: Polygons',
        original_grade: 7,
        original_quarter: 'Quarter 3',
        original_edition: 'First Edition, 2020',
        issuer: 'Department of Education (DepEd) Central Office',
      },
      pdf: {
        available: false,
        status_label: 'PDF not yet available.',
        document_id: null,
        filename: null,
        page_count: 0,
        start_page: 1,
        end_page: 0,
        size_bytes: 0,
      },
      reading_progress: {
        last_page: 1,
        max_page_reached: 1,
        total_pages: 0,
        is_read: false,
        read_completed_at: null,
        last_opened_at: null,
        has_started: false,
      },
    },
    {
      package_id: 'deped-g7-t1-percentages',
      module_id: 'mod-pct',
      deped_code: 'MAT7-T1-NA-W5',
      title: 'Percentages',
      topic: 'Percentages',
      competency: 'Solve problems involving percentage increase, decrease, discounts, commission, sales tax, and simple interest.',
      slot_number: 1,
      sinag_grade: 7,
      sinag_term: 1,
      term_label: 'First Term',
      week_start: 4,
      week_end: 4,
      week_label: 'Week 4',
      competency_order: 1,
      related_module_order: 1,
      domain: 'Number and Algebra',
      placement_status: 'matched',
      placement_review_note: '',
      material_label: 'Unified Supplementary Learning Material',
      attribution: {
        original_title: 'CO_Q2_Mathematics6_Module 5: Solving Problems Involving Percent',
        original_grade: 6,
        original_quarter: 'Quarter 2',
        original_edition: 'First Edition, 2020 (DepEd Central Office ADM Self-Learning Module)',
        issuer: 'Department of Education (DepEd) Central Office — Bureau of Learning Resources (BLR)',
      },
      pdf: {
        available: true,
        status_label: 'PDF • Available to read',
        document_id: 'co-q2-math6-m5-percent',
        filename: 'Grade7_Percentages_CO_Q2_Mathematics6_Module5.pdf',
        page_count: 45,
        start_page: 1,
        end_page: 45,
        size_bytes: 1211981,
        view_url: 'http://localhost:8000/api/v1/library/pdf/open/?token=abc',
        download_url: 'http://localhost:8000/api/v1/library/pdf/open/?token=abc&download=1',
      },
      reading_progress: {
        last_page: 6,
        max_page_reached: 6,
        total_pages: 45,
        is_read: false,
        read_completed_at: null,
        last_opened_at: '2026-11-20T12:00:00Z',
        has_started: true,
      },
    },
    {
      package_id: 'deped-g7-t2-measurement-units',
      module_id: 'mod-units',
      deped_code: 'MAT7-T2-MG-W3',
      title: 'Unit Conversions',
      topic: 'Unit conversions',
      competency: 'Convert units of measure within SI and across systems.',
      slot_number: 1,
      sinag_grade: 7,
      sinag_term: 2,
      term_label: 'Second Term',
      week_start: 1,
      week_end: 2,
      week_label: 'Weeks 1–2',
      competency_order: 1,
      related_module_order: 1,
      domain: 'Measurement and Geometry',
      placement_status: 'matched',
      placement_review_note: '',
      material_label: 'Unified Supplementary Learning Material',
      attribution: {
        original_title: 'CO_Q2_Mathematics 7_Module 1 & Module 2',
        original_grade: 7,
        original_quarter: 'Quarter 2',
        original_edition: '2022 Edition',
        issuer: 'Department of Education (DepEd)',
      },
      pdf: {
        available: false,
        status_label: 'PDF not yet available.',
        document_id: null,
        filename: null,
        page_count: 0,
        start_page: 1,
        end_page: 0,
        size_bytes: 0,
      },
      reading_progress: {
        last_page: 1,
        max_page_reached: 1,
        total_pages: 0,
        is_read: false,
        read_completed_at: null,
        last_opened_at: null,
        has_started: false,
      },
    },
    {
      package_id: 'deped-g9-t3-variation',
      module_id: null,
      deped_code: 'MAT9-T3-NA-W3',
      title: 'Direct, Inverse, Joint, and Combined Variation',
      topic: 'Variation',
      competency: 'Illustrate variation.',
      slot_number: 1,
      sinag_grade: 7,
      sinag_term: 3,
      term_label: 'Third Term',
      week_start: null,
      week_end: null,
      week_label: 'Placement under review',
      competency_order: 2,
      related_module_order: 1,
      domain: 'Number and Algebra',
      placement_status: 'needs_review',
      placement_review_note: 'Not matched to supplied sequence; flagged for review.',
      material_label: 'Unified Supplementary Learning Material',
      attribution: {
        original_title: 'DepEd Module',
        original_grade: 9,
        original_quarter: 'Quarter 2',
        original_edition: 'First Edition',
        issuer: 'DepEd',
      },
      pdf: {
        available: false,
        status_label: 'PDF not yet available.',
        document_id: null,
        filename: null,
        page_count: 0,
        start_page: 1,
        end_page: 0,
        size_bytes: 0,
      },
      reading_progress: {
        last_page: 1,
        max_page_reached: 1,
        total_pages: 0,
        is_read: false,
        read_completed_at: null,
        last_opened_at: null,
        has_started: false,
      },
    },
  ],
};

async function main() {
  const libraryFile = path.resolve(__dirname, '../src/app/(tabs)/library.tsx');
  const req = deferred();
  const detailReq = deferred();
  const pushed = [];
  let popupProps = null;
  function MockPopupModal(props) {
    popupProps = props;
    return { type: 'MockPopupModal', props, children: [] };
  }
  const lib = harness(libraryFile, {
    'expo-router': {
      useLocalSearchParams: () => ({}),
      useRouter: () => ({ push: (r) => pushed.push(r), back() {} }),
    },
    '../../components/PdfMaterialReader': {
      ModulePdfPopupModal: MockPopupModal,
    },
    '../../lib/api': {
      __esModule: true,
      default: { post: async () => ({ data: {} }) },
      readGet: (url) => (url === '/library/modules/' ? req.promise : detailReq.promise),
    },
    '../../lib/pdfLibrary': {
      getLocalReadingProgress: async () => null,
      syncReadingProgress: async () => null,
    },
    '../../lib/serverReads': { studentReads: { peek: () => undefined } },
  });

  lib.render();
  const leaveLib = lib.focus();
  req.resolve({ data: GRADE7_SAMPLE_LIBRARY });
  await settle();

  let tree = expand(lib.render());
  const t1Text = text(tree);
  assert.match(t1Text, /Module Library/);
  assert.match(t1Text, /Grade 7/);
  assert.match(t1Text, /First Term/);
  assert.match(t1Text, /Second Term/);
  assert.match(t1Text, /Third Term/);
  assert.match(t1Text, /Week 1/);
  assert.match(t1Text, /Week 4/);
  assert.match(t1Text, /Percentages/);
  assert.doesNotMatch(t1Text, /Unified Supplementary Learning Material/);
  assert.match(t1Text, /PDF/);
  assert.doesNotMatch(t1Text, /DepEd Source:/);
  assert.match(t1Text, /Resume · p\.\s+6/);
  // No quiz/poll UI inside Module Library
  assert.doesNotMatch(t1Text, /Answer the Quiz/i);
  assert.doesNotMatch(t1Text, /Class Poll/i);
  assert.doesNotMatch(t1Text, /Homework/i);

  // Clicking Open Module opens the Pop-Up PDF Reader Modal directly
  assert.equal(popupProps.visible, false);
  const openPctBtn = all(tree).find(
    (node) => node.props && node.props.accessibilityLabel === 'Open Module: Percentages',
  );
  assert.ok(openPctBtn, 'Open Module button for Percentages exists');
  openPctBtn.props.onPress();
  detailReq.resolve({ data: GRADE7_SAMPLE_LIBRARY.modules[1] });
  await settle();
  tree = expand(lib.render());
  assert.equal(popupProps.visible, true, 'Pop-up PDF modal opens when selecting a module');
  assert.equal(popupProps.module.package_id, 'deped-g7-t1-percentages');
  popupProps.onClose();
  tree = expand(lib.render());
  assert.equal(popupProps.visible, false);

  // Switch to Second Term and verify Weeks 1-2 Unit Conversions + honest missing PDF
  const term2Tab = all(tree).find(
    (node) => node.props && node.props.accessibilityRole === 'tab' && /Second Term/.test(text(node)),
  );
  assert.ok(term2Tab, 'Second Term tab exists');
  term2Tab.props.onPress();
  tree = expand(lib.render());
  const t2Text = text(tree);
  assert.match(t2Text, /Weeks 1–2/);
  assert.match(t2Text, /Unit Conversions/);
  assert.match(t2Text, /PDF not yet available\./);
  assert.match(t2Text, /Open PDF/);

  // Switch to Third Term and verify Placement under review flag
  const term3Tab = all(tree).find(
    (node) => node.props && node.props.accessibilityRole === 'tab' && /Third Term/.test(text(node)),
  );
  term3Tab.props.onPress();
  tree = expand(lib.render());
  const t3Text = text(tree);
  assert.match(t3Text, /Placement under review/);
  assert.match(t3Text, /flagged for review/i);
  leaveLib();

  // Verify Lesson Overview with verified PDF attached
  const overviewFile = path.resolve(__dirname, '../src/app/curriculum/module/[moduleId].tsx');
  const pctDetail = deferred();
  let readerMountedProps = null;
  function MockPdfReader(props) {
    readerMountedProps = props;
    return { type: 'MockPdfReader', props, children: [] };
  }

  const sharedUiMock = {
    AppHeader: (props) => ({ type: 'AppHeader', props: { ...props, children: [props.title, props.subtitle] } }),
    Card: (props) => ({ type: 'Card', props }),
    ChunkyButton: (props) => ({ type: 'ChunkyButton', props: { ...props, children: props.title } }),
    Screen: (props) => ({ type: 'Screen', props }),
    colors: { brand: '#7A304A', gold: '#E9BC58', ink: '#3D2230', muted: '#785A46', surface: '#FFFDF8' },
    radius: { md: 12 },
    space: { xs: 4, sm: 8, md: 16, lg: 24, huge: 48 },
    typography: { bodySm: {}, label: {}, title: {} },
  };

  let overviewFocus;
  const ov = harness(overviewFile, {
    'expo-router': {
      useLocalSearchParams: () => ({ moduleId: 'deped-g7-t1-percentages' }),
      useRouter: () => ({ push() {}, back() {} }),
    },
    '../../../../../sinag_shared/useReadRefresh': {
      useReadRefresh: (cb) => {
        overviewFocus = cb;
      },
    },
    '../../../../../sinag_shared/ui': sharedUiMock,
    '../../../lib/api': {
      __esModule: true,
      default: { post: async () => ({ data: {} }) },
      readGet: () => pctDetail.promise,
    },
    '../../../lib/availability': { apiErrorMessage: (_e, fallback) => fallback || 'Error' },
    '../../../lib/serverReads': { studentReads: { peek: () => undefined } },
    '../../../lib/pdfLibrary': {
      getLocalReadingProgress: async () => null,
      syncReadingProgress: async (_api, _pkg, payload) => ({
        last_page: payload.last_page || 6,
        max_page_reached: payload.last_page || 6,
        total_pages: 45,
        is_read: Boolean(payload.is_read),
        read_completed_at: payload.is_read ? '2026-11-20T12:05:00Z' : null,
        last_opened_at: '2026-11-20T12:05:00Z',
        has_started: true,
      }),
    },
    '../../../components/PdfMaterialReader': {
      __esModule: true,
      default: MockPdfReader,
    },
  });

  ov.render();
  const closeOv = overviewFocus();
  pctDetail.resolve({ data: GRADE7_SAMPLE_LIBRARY.modules[1] });
  await settle();

  const ovTree = expand(ov.render());
  const ovText = text(ovTree);
  assert.match(ovText, /Lesson Overview/);
  assert.match(ovText, /Percentages/);
  assert.match(ovText, /Grade\s+7\s+·\s+First Term/);
  assert.match(ovText, /Week 4/);
  assert.match(ovText, /Unified Supplementary Learning Material/);
  assert.match(ovText, /CO_Q2_Mathematics6_Module 5: Solving Problems Involving Percent/);
  assert.match(ovText, /Grade\s+6\s+·\s+Quarter 2/);
  assert.match(ovText, /Mark as Read/);
  // Must NOT show any quiz / poll controls
  assert.doesNotMatch(ovText, /Answer the Quiz/i);
  assert.doesNotMatch(ovText, /Start quiz/i);
  assert.doesNotMatch(ovText, /Class Poll/i);
  assert.doesNotMatch(ovText, /Activities in this lesson/i);
  // Embedded PDF reader receives actual PDF and resumes at page 6
  assert.ok(readerMountedProps, 'PdfMaterialReader mounted for verified PDF');
  assert.equal(readerMountedProps.initialPage, 6);
  assert.equal(readerMountedProps.pdf.available, true);
  closeOv();

  // Verify Lesson Overview for missing PDF shows honest notice (no lecture note substitution)
  readerMountedProps = null;
  const missingDetail = deferred();
  let missingFocus;
  const missingOv = harness(overviewFile, {
    'expo-router': {
      useLocalSearchParams: () => ({ moduleId: 'deped-g7-t2-measurement-units' }),
      useRouter: () => ({ push() {}, back() {} }),
    },
    '../../../../../sinag_shared/useReadRefresh': {
      useReadRefresh: (cb) => {
        missingFocus = cb;
      },
    },
    '../../../../../sinag_shared/ui': sharedUiMock,
    '../../../lib/api': {
      __esModule: true,
      default: { post: async () => ({ data: {} }) },
      readGet: () => missingDetail.promise,
    },
    '../../../lib/availability': { apiErrorMessage: (_e, fallback) => fallback || 'Error' },
    '../../../lib/serverReads': { studentReads: { peek: () => undefined } },
    '../../../lib/pdfLibrary': {
      getLocalReadingProgress: async () => null,
      syncReadingProgress: async () => null,
    },
    '../../../components/PdfMaterialReader': {
      __esModule: true,
      default: MockPdfReader,
    },
  });
  missingOv.render();
  const closeMissing = missingFocus();
  missingDetail.resolve({ data: GRADE7_SAMPLE_LIBRARY.modules[2] });
  await settle();
  const missingText = text(expand(missingOv.render()));
  assert.match(missingText, /Unit Conversions/);
  assert.match(missingText, /Weeks 1–2/);
  assert.match(missingText, /PDF not yet available\./);
  assert.equal(readerMountedProps, null, 'PdfMaterialReader is not mounted when PDF is missing');
  assert.doesNotMatch(missingText, /Answer the Quiz/i);
  closeMissing();

  console.log('Module Library & Lesson Overview frontend checks passed.');
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
