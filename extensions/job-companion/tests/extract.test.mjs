import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalizeJobUrl,
  deriveAtsIdentity,
  detectAts,
  extractFeedJobCards,
  extractJobPage,
  fingerprintJob,
} from '../extract.js';

test('canonical URL removes fragments and tracking without dropping job identity', () => {
  assert.equal(
    canonicalizeJobUrl('https://www.boards.greenhouse.io/acme/jobs/123/?utm_source=email&foo=1#apply'),
    'https://boards.greenhouse.io/acme/jobs/123?foo=1',
  );
});

test('canonical URL removes secrets but preserves ambiguous job identity parameters', () => {
  assert.equal(
    canonicalizeJobUrl('https://user:password@jobs.example.com/opening?ref=role-42&invite_token=secret&email=person%40example.com'),
    'https://jobs.example.com/opening?ref=role-42',
  );
});

test('canonical URL strips candidate/cv/resume query params (aligned with popup sanitizer)', () => {
  assert.equal(
    canonicalizeJobUrl(
      'https://jobs.example.com/opening?candidate=42&cv=https%3A%2F%2Fcdn.example%2Fcv.pdf&resume=abc&ref=role-42',
    ),
    'https://jobs.example.com/opening?ref=role-42',
  );
});

test('canonical URL preserves Greenhouse public job tokens', () => {
  const url = 'https://boards.greenhouse.io/embed/job_app?for=acme&token=12345&utm_source=mail';
  assert.equal(canonicalizeJobUrl(url), 'https://boards.greenhouse.io/embed/job_app?for=acme&token=12345');
  assert.deepEqual(deriveAtsIdentity(url), { ats: 'greenhouse', externalId: '12345' });
  assert.equal(fingerprintJob({ url }), 'greenhouse:12345');
});

test('unsupported URL schemes never become job identities', () => {
  assert.equal(canonicalizeJobUrl('javascript:alert(1)'), '');
});

test('invalid JSON-LD job URLs fall back to the active HTTP page', () => {
  const documentStub = {
    title: 'Safe job page',
    querySelectorAll(selector) {
      return selector.includes('ld+json')
        ? [{ textContent: JSON.stringify({ '@type': 'JobPosting', title: 'Engineer', url: 'javascript:alert(1)' }) }]
        : [];
    },
    querySelector() {
      return null;
    },
  };
  const job = extractJobPage('https://jobs.example.com/engineer', documentStub);
  assert.equal(job.canonicalUrl, 'https://jobs.example.com/engineer');
});

test('ATS identities produce stable fingerprints', () => {
  assert.deepEqual(deriveAtsIdentity('https://jobs.lever.co/acme/ABC-123?lever-source=feed'), {
    ats: 'lever',
    externalId: 'ABC-123',
  });
  assert.equal(fingerprintJob({ url: 'https://jobs.lever.co/acme/ABC-123?utm_campaign=x' }), 'lever:abc-123');
});

test('ATS detection is host-bound and ignores vendor words in job paths', () => {
  assert.equal(detectAts('https://careers.example.com/jobs/workday-platform-engineer'), 'generic');
  assert.equal(detectAts('https://acme.wd5.myworkdaysite.com/job/R-101'), 'workday');
});

test('Workday identity stays stable across localized title slugs', () => {
  const first = 'https://acme.wd5.myworkdayjobs.com/en-US/Careers/job/Chicago/Platform-Engineer_R-10421';
  const second = 'https://acme.wd5.myworkdayjobs.com/fr-FR/Careers/job/Chicago/Ingenieur-Plateforme?jobId=R-10421';
  assert.deepEqual(deriveAtsIdentity(first), { ats: 'workday', externalId: 'R-10421' });
  assert.deepEqual(deriveAtsIdentity(second), { ats: 'workday', externalId: 'R-10421' });
  assert.equal(fingerprintJob({ url: first }), fingerprintJob({ url: second }));
});

test('JSON-LD JobPosting wins over generic DOM fallbacks', () => {
  const posting = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: 'Senior Platform Engineer',
    hiringOrganization: { name: 'Acme Labs' },
    jobLocation: { address: { addressLocality: 'Chicago', addressRegion: 'IL', addressCountry: 'US' } },
    description: '<p>Build reliable systems.</p>',
    identifier: { value: 'job-42' },
    url: 'https://boards.greenhouse.io/acme/jobs/42?gh_src=feed',
  };
  const documentStub = {
    title: 'Fallback title',
    querySelectorAll(selector) {
      return selector.includes('ld+json') ? [{ textContent: JSON.stringify(posting) }] : [];
    },
    querySelector() {
      return null;
    },
  };
  const job = extractJobPage('https://example.com/careers/42', documentStub);
  assert.equal(job.title, 'Senior Platform Engineer');
  assert.equal(job.company, 'Acme Labs');
  assert.equal(job.location, 'Chicago, IL, US');
  assert.equal(job.canonicalUrl, 'https://boards.greenhouse.io/acme/jobs/42');
  assert.equal(job.fingerprint, 'greenhouse:job-42');
  assert.equal(job.detection.method, 'json-ld');
});

test('semantic DOM fallback extracts a usable generic job card', () => {
  const nodes = new Map([
    ['h1', { textContent: 'Frontend Engineer' }],
    ['.company-name', { textContent: 'Northstar' }],
    ['.location', { textContent: 'Remote — US' }],
    ['meta[property="og:description"]', { content: 'Build thoughtful product interfaces.' }],
  ]);
  const documentStub = {
    title: 'Fallback',
    querySelectorAll() {
      return [];
    },
    querySelector(selector) {
      return nodes.get(selector) || null;
    },
  };
  const job = extractJobPage('https://careers.example.com/openings/frontend?utm_medium=social', documentStub);
  assert.equal(job.title, 'Frontend Engineer');
  assert.equal(job.company, 'Northstar');
  assert.equal(job.location, 'Remote — US');
  assert.equal(job.canonicalUrl, 'https://careers.example.com/openings/frontend');
  assert.equal(job.detection.method, 'dom');
  assert.equal(job.detection.confidence, 0.86);
});

test('rich JSON-LD produces deterministic structured job insights', () => {
  const posting = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: 'Senior Platform Engineer',
    hiringOrganization: { name: 'Acme Labs' },
    jobLocationType: 'TELECOMMUTE',
    jobLocation: { address: { addressCountry: 'US' } },
    employmentType: ['FULL_TIME', 'CONTRACTOR'],
    baseSalary: {
      currency: 'USD',
      value: { minValue: 120000, maxValue: 160000, unitText: 'YEAR' },
    },
    validThrough: '2026-12-31',
    skills: ['TypeScript', 'React', 'PostgreSQL', 'AWS', 'Kubernetes', 'Docker'],
    description:
      'Build and operate a reliable platform using TypeScript, JavaScript, React, Node.js, PostgreSQL, AWS, Kubernetes, and Docker for teams around the world.',
    url: 'https://jobs.lever.co/acme/platform-123',
  };
  const documentStub = {
    title: 'Fallback',
    querySelectorAll(selector) {
      return selector.includes('ld+json') ? [{ textContent: JSON.stringify(posting) }] : [];
    },
    querySelector() {
      return null;
    },
  };

  const job = extractJobPage('https://careers.example.com/platform', documentStub);

  for (const field of ['url', 'canonicalUrl', 'fingerprint', 'ats', 'externalId', 'title', 'company', 'location', 'description', 'employmentType', 'salary', 'datePosted', 'validThrough', 'source', 'embeddedAtsOrigins', 'detectedAt', 'detection']) {
    assert.ok(Object.hasOwn(job, field), `legacy field ${field} remains present`);
  }
  assert.equal(job.employmentType, 'FULL_TIME,CONTRACTOR');
  assert.equal(job.salary, 'USD 120000–160000 per year');
  assert.deepEqual(job.insights.employmentTypes, ['Full-time', 'Contract']);
  assert.equal(job.insights.workplaceType, 'Remote');
  assert.deepEqual(job.insights.salary, {
    display: 'USD 120000–160000 per year',
    value: null,
    min: 120000,
    max: 160000,
    currency: 'USD',
    unit: 'year',
  });
  assert.equal(job.insights.validThrough, '2026-12-31');
  assert.equal(job.insights.seniority, 'Senior');
  assert.equal(job.insights.skills.length, 8);
  assert.deepEqual(job.insights.skills.slice(0, 6), posting.skills);
  assert.equal(job.insights.completeness, 100);
  assert.ok(job.insights.signals.includes('Structured JobPosting data found'));
  assert.ok(job.insights.signals.includes('Compensation from structured'));
});

test('labeled DOM fields infer conservative employment, workplace, salary, and skills', () => {
  const nodes = new Map([
    ['h1', { textContent: 'Staff Software Engineer' }],
    ['.company-name', { textContent: 'Northstar Systems' }],
    ['.location', { textContent: 'Hybrid in Austin, TX' }],
    ['.employment-type', { textContent: 'Full-time' }],
    ['.salary-range', { textContent: 'USD 150,000 - 190,000 per year' }],
    [
      '[data-testid="job-description"]',
      {
        textContent:
          'Build reliable services with TypeScript, React, Node.js, PostgreSQL, AWS, Docker, and Terraform. Partner closely with product and design teams.',
      },
    ],
    [
      '[itemprop="validThrough"]',
      {
        textContent: 'Apply by November 30',
        getAttribute(name) {
          return name === 'datetime' ? '2026-11-30' : null;
        },
      },
    ],
  ]);
  const documentStub = {
    title: 'Fallback',
    querySelectorAll() {
      return [];
    },
    querySelector(selector) {
      return nodes.get(selector) || null;
    },
  };

  const job = extractJobPage('https://careers.example.com/staff-engineer', documentStub);

  assert.deepEqual(job.insights.employmentTypes, ['Full-time']);
  assert.equal(job.insights.workplaceType, 'Hybrid');
  assert.equal(job.insights.salary.display, 'USD 150,000 - 190,000 per year');
  assert.equal(job.insights.salary.min, 150000);
  assert.equal(job.insights.salary.max, 190000);
  assert.equal(job.insights.salary.currency, 'USD');
  assert.equal(job.insights.salary.unit, 'year');
  assert.equal(job.insights.validThrough, '2026-11-30');
  assert.equal(job.insights.seniority, 'Staff');
  assert.deepEqual(job.insights.skills.slice(0, 4), ['TypeScript', 'React', 'Node.js', 'PostgreSQL']);
  assert.equal(job.insights.completeness, 100);
  assert.ok(job.insights.signals.includes('Compensation from labeled page text'));
});

test('malformed optional JSON-LD never invents insight values', () => {
  const posting = {
    '@type': 'JobPosting',
    title: 'Engineer',
    hiringOrganization: { name: 'Acme' },
    description: 'Build useful things.',
    employmentType: { value: 'FULL_TIME' },
    jobLocationType: { value: 'TELECOMMUTE' },
    baseSalary: { currency: 'USD', value: { minValue: 'many', maxValue: {} } },
    validThrough: '2026-02-30',
    skills: [{ name: 'JavaScript' }, 'x', 'this candidate is much too long to be a reliable individual skill value'],
  };
  const documentStub = {
    title: 'Fallback',
    querySelectorAll(selector) {
      return selector.includes('ld+json') ? [{ textContent: JSON.stringify(posting) }] : [];
    },
    querySelector() {
      return null;
    },
  };

  const job = extractJobPage('https://jobs.example.com/engineer', documentStub);

  assert.deepEqual(job.insights.employmentTypes, []);
  assert.equal(job.insights.workplaceType, '');
  assert.deepEqual(job.insights.salary, {
    display: '',
    value: null,
    min: null,
    max: null,
    currency: '',
    unit: '',
  });
  assert.equal(job.insights.validThrough, '');
  assert.equal(job.insights.seniority, '');
  assert.deepEqual(job.insights.skills, []);
  assert.ok(Number.isInteger(job.insights.completeness));
});

test('generic career copy and negated phrases resist job-insight false positives', () => {
  const nodes = new Map([
    ['h1', { textContent: 'Careers at Acme | Acme' }],
    ['.company-name', { textContent: 'Acme' }],
    ['.location', { textContent: 'Remote employee resources' }],
    [
      'meta[property="og:description"]',
      {
        content:
          'Our senior leaders support full-time employees. This is not a contract role listing. The Go team publishes salary transparency guides.',
      },
    ],
  ]);
  const documentStub = {
    title: 'Careers at Acme | Acme',
    querySelectorAll() {
      return [];
    },
    querySelector(selector) {
      return nodes.get(selector) || null;
    },
  };

  const job = extractJobPage('https://example.com/careers', documentStub);

  assert.deepEqual(job.insights.employmentTypes, []);
  assert.equal(job.insights.workplaceType, '');
  assert.equal(job.insights.seniority, '');
  assert.deepEqual(job.insights.skills, []);
  assert.equal(job.insights.salary.display, '');
  assert.ok(job.insights.signals.includes('Limited job-specific page data'));
  assert.ok(job.insights.signals.includes('Missing specific title'));
});

test('job insight selectors ignore content inside application forms', () => {
  const formNode = {
    textContent: 'PRIVATE CANDIDATE VALUE USD 999,999 per year SecretSkill',
    closest(selector) {
      return selector === 'form' ? {} : null;
    },
  };
  const nodes = new Map([
    ['h1', { textContent: 'Software Engineer' }],
    ['.company-name', { textContent: 'Acme' }],
    ['meta[property="og:description"]', { content: 'Build reliable customer-facing software.' }],
    ['.salary', formNode],
    ['.skills', formNode],
  ]);
  const documentStub = {
    title: 'Software Engineer',
    querySelectorAll() {
      return [];
    },
    querySelector(selector) {
      return nodes.get(selector) || null;
    },
  };

  const job = extractJobPage('https://jobs.example.com/software-engineer', documentStub);

  assert.equal(job.insights.salary.display, '');
  assert.deepEqual(job.insights.skills, []);
  assert.equal(JSON.stringify(job.insights).includes('PRIVATE CANDIDATE VALUE'), false);
  assert.equal(JSON.stringify(job.insights).includes('SecretSkill'), false);
});

test('salary inference does not mistake bonus percentages for a pay range', () => {
  const nodes = new Map([
    ['h1', { textContent: 'Backend Engineer' }],
    ['.company-name', { textContent: 'Acme' }],
    ['.salary', { textContent: 'USD 120,000 plus a 10% annual bonus' }],
    [
      'meta[property="og:description"]',
      { content: 'Candidates react quickly and excel in ambiguous backend service environments.' },
    ],
  ]);
  const documentStub = {
    title: 'Backend Engineer',
    querySelectorAll() {
      return [];
    },
    querySelector(selector) {
      return nodes.get(selector) || null;
    },
  };

  const job = extractJobPage('https://jobs.example.com/backend-engineer', documentStub);

  assert.equal(job.insights.salary.value, 120000);
  assert.equal(job.insights.salary.min, null);
  assert.equal(job.insights.salary.max, null);
  assert.equal(job.insights.salary.currency, 'USD');
  assert.equal(job.insights.salary.unit, '');
  assert.deepEqual(job.insights.skills, []);
});

test('LinkedIn detection is host-bound and never matches vendor words in a path', () => {
  assert.equal(detectAts('https://careers.example.com/jobs/linkedin-integration-specialist'), 'generic');
  assert.equal(detectAts('https://jobs.example.com/indeed-partnerships-role'), 'generic');
  assert.equal(detectAts('https://www.linkedin.com/jobs/view/3812345678'), 'linkedin');
  assert.equal(detectAts('https://www.indeed.com/viewjob?jk=abc123def456'), 'indeed');
  assert.equal(detectAts('https://de.indeed.com/viewjob?jk=abc123def456'), 'indeed');
});

test('LinkedIn and Indeed canonical URLs keep the public job id and drop tracking', () => {
  assert.equal(
    canonicalizeJobUrl('https://www.linkedin.com/jobs/view/3812345678/?refId=abc&trackingId=xyz&trk=public&utm_source=share'),
    'https://linkedin.com/jobs/view/3812345678',
  );
  assert.equal(
    canonicalizeJobUrl('https://www.linkedin.com/jobs/search/?currentJobId=3812345678&refId=abc&position=4&pageNum=0'),
    'https://linkedin.com/jobs/search?currentJobId=3812345678',
  );
  assert.equal(
    canonicalizeJobUrl('https://www.indeed.com/viewjob?jk=abc123def456&from=serp&tk=trackingtoken&vjs=3'),
    'https://indeed.com/viewjob?jk=abc123def456',
  );
  assert.deepEqual(deriveAtsIdentity('https://www.linkedin.com/jobs/view/senior-go-engineer-at-globex-3812345678?trk=public'), {
    ats: 'linkedin',
    externalId: '3812345678',
  });
  assert.deepEqual(deriveAtsIdentity('https://www.indeed.com/viewjob?jk=abc123def456&from=serp'), {
    ats: 'indeed',
    externalId: 'abc123def456',
  });
  assert.equal(fingerprintJob({ url: 'https://www.linkedin.com/jobs/view/3812345678?refId=x' }), 'linkedin:3812345678');
  assert.equal(fingerprintJob({ url: 'https://www.indeed.com/viewjob?jk=ABC123&from=serp' }), 'indeed:abc123');
});

test('LinkedIn JSON-LD job view resolves to expected fields and identity', () => {
  const posting = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: 'Senior Backend Engineer',
    hiringOrganization: { name: 'Globex' },
    jobLocation: { address: { addressLocality: 'Berlin', addressCountry: 'DE' } },
    description: '<p>Own our distributed Go services and mentor the platform team as it scales.</p>',
    url: 'https://www.linkedin.com/jobs/view/3812345678/',
  };
  const documentStub = {
    title: 'Senior Backend Engineer | LinkedIn',
    querySelectorAll(selector) {
      return selector.includes('ld+json') ? [{ textContent: JSON.stringify(posting) }] : [];
    },
    querySelector() {
      return null;
    },
  };
  const job = extractJobPage('https://www.linkedin.com/jobs/view/3812345678/?refId=x&trackingId=y', documentStub);
  assert.equal(job.title, 'Senior Backend Engineer');
  assert.equal(job.company, 'Globex');
  assert.equal(job.location, 'Berlin, DE');
  assert.ok(job.description.includes('distributed Go services'));
  assert.equal(job.canonicalUrl, 'https://linkedin.com/jobs/view/3812345678');
  assert.equal(job.ats, 'linkedin');
  assert.equal(job.fingerprint, 'linkedin:3812345678');
  assert.equal(job.detection.method, 'json-ld');
  assert.ok(job.insights.completeness > 0);
});

test('LinkedIn semantic DOM job view falls back to top-card selectors', () => {
  const nodes = new Map([
    ['.top-card-layout__title', { textContent: 'Staff Frontend Engineer' }],
    ['.topcard__org-name-link', { textContent: 'Initech' }],
    ['.topcard__flavor--bullet', { textContent: 'Remote, United States' }],
    [
      '.description__text',
      { textContent: 'Build delightful product surfaces with React, TypeScript, and Node.js for a global user base.' },
    ],
  ]);
  const documentStub = {
    title: 'Staff Frontend Engineer',
    querySelectorAll() {
      return [];
    },
    querySelector(selector) {
      return nodes.get(selector) || null;
    },
  };
  const job = extractJobPage('https://www.linkedin.com/jobs/view/9988776655?trk=public-jobs', documentStub);
  assert.equal(job.title, 'Staff Frontend Engineer');
  assert.equal(job.company, 'Initech');
  assert.equal(job.location, 'Remote, United States');
  assert.ok(job.description.includes('React'));
  assert.equal(job.ats, 'linkedin');
  assert.equal(job.fingerprint, 'linkedin:9988776655');
  assert.equal(job.canonicalUrl, 'https://linkedin.com/jobs/view/9988776655');
  assert.equal(job.detection.method, 'ats-linkedin');
  assert.equal(job.insights.workplaceType, 'Remote');
});

test('Indeed semantic DOM job view falls back to jobsearch selectors', () => {
  const nodes = new Map([
    ['.jobsearch-JobInfoHeader-title', { textContent: 'Data Engineer' }],
    ['[data-company-name]', { textContent: 'Umbrella Corp' }],
    ['[data-testid="inlineHeader-companyLocation"]', { textContent: 'Austin, TX' }],
    [
      '#jobDescriptionText',
      { textContent: 'Design and operate reliable batch and streaming data pipelines with Python and Apache Spark.' },
    ],
  ]);
  const documentStub = {
    title: 'Data Engineer - Umbrella Corp',
    querySelectorAll() {
      return [];
    },
    querySelector(selector) {
      return nodes.get(selector) || null;
    },
  };
  const job = extractJobPage('https://www.indeed.com/viewjob?jk=abc123def456&from=serp&tk=trackingtoken', documentStub);
  assert.equal(job.title, 'Data Engineer');
  assert.equal(job.company, 'Umbrella Corp');
  assert.equal(job.location, 'Austin, TX');
  assert.ok(job.description.includes('Apache Spark'));
  assert.equal(job.ats, 'indeed');
  assert.equal(job.fingerprint, 'indeed:abc123def456');
  assert.equal(job.canonicalUrl, 'https://indeed.com/viewjob?jk=abc123def456');
  assert.equal(job.detection.method, 'ats-indeed');
});

test('plain career page yields semantic fields and gates generic landing insights', () => {
  const realNodes = new Map([
    ['h1', { textContent: 'Backend Platform Engineer' }],
    ['.company-name', { textContent: 'Contoso' }],
    ['.location', { textContent: 'Toronto, Canada' }],
    ['meta[property="og:description"]', { content: 'Own reliability for our Go and PostgreSQL services.' }],
  ]);
  const realJob = extractJobPage('https://careers.contoso.com/openings/backend-platform?utm_medium=social', {
    title: 'Backend Platform Engineer',
    querySelectorAll() {
      return [];
    },
    querySelector(selector) {
      return realNodes.get(selector) || null;
    },
  });
  assert.equal(realJob.title, 'Backend Platform Engineer');
  assert.equal(realJob.company, 'Contoso');
  assert.equal(realJob.location, 'Toronto, Canada');
  assert.equal(realJob.canonicalUrl, 'https://careers.contoso.com/openings/backend-platform');
  assert.equal(realJob.detection.method, 'dom');
  assert.ok(realJob.insights.completeness > 0);

  const landingJob = extractJobPage('https://contoso.com/careers', {
    title: 'Careers at Contoso',
    querySelectorAll() {
      return [];
    },
    querySelector(selector) {
      return selector === 'h1' ? { textContent: 'Jobs at Contoso' } : null;
    },
  });
  assert.deepEqual(landingJob.insights.employmentTypes, []);
  assert.equal(landingJob.insights.workplaceType, '');
  assert.equal(landingJob.insights.seniority, '');
  assert.deepEqual(landingJob.insights.skills, []);
  assert.ok(landingJob.insights.signals.includes('Limited job-specific page data'));
});

test('aggregator page advertising an ATS apply link fingerprints to the ATS identity', () => {
  const posting = {
    '@type': 'JobPosting',
    title: 'Senior Go Engineer',
    hiringOrganization: { name: 'Globex' },
    description: 'Build reliable Go services for a global platform team.',
    url: 'https://www.linkedin.com/jobs/view/3812345678/',
  };
  const applyAnchor = {
    href: 'https://boards.greenhouse.io/globex/jobs/7654321?gh_src=linkedin',
    textContent: 'Apply on company website',
    closest() {
      return null;
    },
    getAttribute(name) {
      if (name === 'href') return this.href;
      return null;
    },
  };
  const documentStub = {
    title: 'Senior Go Engineer | LinkedIn',
    querySelectorAll(selector) {
      if (selector.includes('ld+json')) return [{ textContent: JSON.stringify(posting) }];
      if (selector === 'a[href]') return [applyAnchor];
      return [];
    },
    querySelector() {
      return null;
    },
  };
  const job = extractJobPage('https://www.linkedin.com/jobs/view/3812345678/?refId=x', documentStub);
  assert.equal(job.ats, 'greenhouse');
  assert.equal(job.fingerprint, 'greenhouse:7654321');
  assert.equal(job.fingerprint, fingerprintJob({ url: 'https://boards.greenhouse.io/globex/jobs/7654321' }));
  assert.equal(job.applyUrl, 'https://boards.greenhouse.io/globex/jobs/7654321');
  assert.ok(job.insights.signals.includes('Employer greenhouse apply link detected'));
});

test('aggregator canonicalization ignores an ambiguous set of apply links', () => {
  const posting = {
    '@type': 'JobPosting',
    title: 'Product Engineer',
    hiringOrganization: { name: 'Globex' },
    description: 'Ship product features end to end.',
    url: 'https://www.linkedin.com/jobs/view/5555555555/',
  };
  const anchors = [
    { href: 'https://boards.greenhouse.io/globex/jobs/111', textContent: 'Apply here', closest: () => null, getAttribute() { return null; } },
    { href: 'https://jobs.lever.co/globex/222', textContent: 'Apply now', closest: () => null, getAttribute() { return null; } },
  ];
  const documentStub = {
    title: 'Product Engineer | LinkedIn',
    querySelectorAll(selector) {
      if (selector.includes('ld+json')) return [{ textContent: JSON.stringify(posting) }];
      if (selector === 'a[href]') return anchors;
      return [];
    },
    querySelector() {
      return null;
    },
  };
  const job = extractJobPage('https://www.linkedin.com/jobs/view/5555555555/', documentStub);
  assert.equal(job.ats, 'linkedin');
  assert.equal(job.fingerprint, 'linkedin:5555555555');
});

test('insight extraction stays self-contained for scripting injection', () => {
  const injectedExtract = Function(`"use strict"; return (${extractJobPage.toString()});`)();
  const posting = {
    '@type': 'JobPosting',
    title: 'Remote Engineer',
    hiringOrganization: { name: 'Acme' },
    jobLocationType: 'TELECOMMUTE',
  };
  const documentStub = {
    title: 'Remote Engineer',
    querySelectorAll(selector) {
      return selector.includes('ld+json') ? [{ textContent: JSON.stringify(posting) }] : [];
    },
    querySelector() {
      return null;
    },
  };

  const job = injectedExtract('https://jobs.example.com/remote-engineer', documentStub);

  assert.equal(job.insights.workplaceType, 'Remote');
  assert.ok(job.insights.signals.includes('Structured JobPosting data found'));
});

test('extended job boards (Glassdoor, ZipRecruiter, Dice, Wellfound, Handshake) resolve ATS and identity', () => {
  const gdUrl = canonicalizeJobUrl('https://www.glassdoor.com/job-listing/senior-engineer-acme-JV_IC1147401_KO0,15_KE16,20.htm?jl=1008899776&vt=test');
  assert.equal(detectAts(gdUrl), 'glassdoor');
  assert.equal(deriveAtsIdentity(gdUrl).externalId, '1008899776');

  const zrUrl = canonicalizeJobUrl('https://www.ziprecruiter.com/jobs/lead-architect-d83f2a1b?job_id=d83f2a1b&lvk=123');
  assert.equal(detectAts(zrUrl), 'ziprecruiter');
  assert.equal(deriveAtsIdentity(zrUrl).externalId, 'd83f2a1b');

  const diceUrl = canonicalizeJobUrl('https://www.dice.com/job-detail/fe8b9c0d-1234-5678-90ab-cdef12345678?utm_source=test');
  assert.equal(detectAts(diceUrl), 'dice');
  assert.equal(deriveAtsIdentity(diceUrl).externalId, 'fe8b9c0d-1234-5678-90ab-cdef12345678');

  const wfUrl = canonicalizeJobUrl('https://wellfound.com/jobs/1234567-frontend-developer?utm_campaign=share');
  assert.equal(detectAts(wfUrl), 'wellfound');
  assert.equal(deriveAtsIdentity(wfUrl).externalId, '1234567');

  const hsUrl = canonicalizeJobUrl('https://joinhandshake.com/stu/jobs/987654?ref=search');
  assert.equal(detectAts(hsUrl), 'handshake');
  assert.equal(deriveAtsIdentity(hsUrl).externalId, '987654');
});

test('reading time and requirement complexity are computed on extracted jobs', () => {
  const documentStub = {
    title: 'Staff Platform Engineer',
    querySelectorAll(selector) {
      return selector.includes('ld+json') ? [{
        textContent: JSON.stringify({
          '@type': 'JobPosting',
          title: 'Staff Platform Engineer',
          description: 'We are seeking an engineer. '.repeat(100) + '\n- Experience with Kubernetes\n- Experience with Go\n- Experience with Terraform\n- 5+ years experience\n',
          skills: ['Kubernetes', 'Go', 'Terraform', 'PostgreSQL', 'Docker'],
        }),
      }] : [];
    },
    querySelector() {
      return null;
    },
  };

  const job = extractJobPage('https://jobs.example.com/staff-platform', documentStub);
  assert.ok(job.insights.readingTime);
  assert.equal(job.insights.readingTime.minutes >= 1, true);
  assert.match(job.insights.readingTime.display, /\d+\s+min\s+read/);
  assert.ok(job.insights.complexity);
  assert.ok(['Standard', 'Moderate', 'High'].includes(job.insights.complexity.level));
});

test('26-platform enterprise ATS hosts detect and fingerprint deterministically (F20)', () => {
  const cases = [
    ['https://ats.rippling.com/acme-careers/jobs/88442211-abcd', 'rippling', '88442211-abcd'],
    ['https://jobs.gem.com/linearbits/am9iLXBvc3Rpbmc6MTIzNA', 'gem', 'am9iLXBvc3Rpbmc6MTIzNA'],
    ['https://jobs.jobvite.com/acme/job/oX99fw1', 'jobvite', 'oX99fw1'],
    ['https://acme.applytojob.com/apply/AbCdEf123/Senior-Engineer', 'jazzhr', 'AbCdEf123'],
    ['https://acme.recruitee.com/o/staff-distributed-systems-engineer', 'recruitee', 'staff-distributed-systems-engineer'],
    ['https://acme.jobs.personio.de/job/1492831', 'personio', '1492831'],
    ['https://acme.pinpointhq.com/postings/9f8e7d6c-1234', 'pinpoint', '9f8e7d6c-1234'],
    ['https://app.dover.com/apply/acme/7a6b5c4d-9999', 'dover', '7a6b5c4d-9999'],
    ['https://acme.breezy.hr/p/44556677-backend-lead', 'breezy', '44556677-backend-lead'],
    ['https://career4.successfactors.com/career?jobId=54321&company=acme', 'successfactors', '54321'],
    ['https://acme.eightfold.ai/careers/job/89101112', 'eightfold', '89101112'],
    ['https://fa-abcd-saasfaprod1.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/job/2048', 'oraclecloud', '2048'],
  ];
  for (const [rawUrl, expectedAts, expectedId] of cases) {
    assert.equal(detectAts(rawUrl), expectedAts, `detectAts for ${rawUrl}`);
    const identity = deriveAtsIdentity(canonicalizeJobUrl(rawUrl));
    assert.equal(identity.ats, expectedAts, `identity.ats for ${rawUrl}`);
    assert.equal(identity.externalId, expectedId, `identity.externalId for ${rawUrl}`);
  }
});

test('posting health (F6), policy radar (F10), contacts (F9), and Markdown snapshot (F16) extract cleanly', () => {
  const staleDate = new Date(Date.now() - 95 * 86_400_000).toISOString().slice(0, 10);
  const posting = {
    '@type': 'JobPosting',
    title: 'Principal Distributed Systems Engineer',
    datePosted: staleDate,
    hiringOrganization: { name: 'Apex Staffing Partners' },
    description: [
      'We are building a talent pool for future openings on behalf of our Fortune 500 client.',
      'Candidates must be a U.S. Citizen with an active Top Secret / SCI clearance.',
      'We are unable to sponsor H-1B or OPT visas at this time. Relocation assistance provided.',
      'Reach out to Hiring Manager: Jordan Rivera or email talent@apexstaffing.example.com.',
      'Experience with Go, Kubernetes, and PostgreSQL required.',
    ].join('\n\n'),
  };
  const linkedinRecruiterLink = {
    href: 'https://www.linkedin.com/in/jordan-rivera-recruiting/',
    textContent: 'Jordan Rivera — Technical Recruiter',
    closest: () => null,
    getAttribute(name) {
      return name === 'href' ? this.href : null;
    },
  };
  const docStub = {
    title: 'Principal Distributed Systems Engineer',
    querySelectorAll(selector) {
      if (selector.includes('ld+json')) return [{ textContent: JSON.stringify(posting) }];
      if (selector === 'a[href]') return [linkedinRecruiterLink];
      return [];
    },
    querySelector() {
      return null;
    },
  };

  const job = extractJobPage('https://ats.rippling.com/apex/jobs/998877', docStub);
  assert.equal(job.ats, 'rippling');
  // F6 Posting health flags stale age + evergreen talent pool + staffing agency + missing salary
  const health = job.insights.postingHealth;
  assert.ok(health, 'postingHealth present');
  assert.ok(health.score < 70, `expected penalized score, got ${health.score}`);
  assert.ok(health.ageDays >= 90);
  const flagCodes = health.flags.map((flag) => flag.code);
  assert.ok(flagCodes.includes('stale_posting'), `flags: ${JSON.stringify(flagCodes)}`);
  assert.ok(flagCodes.includes('evergreen_pool'), `flags: ${JSON.stringify(flagCodes)}`);
  assert.ok(flagCodes.includes('third_party_recruiter'), `flags: ${JSON.stringify(flagCodes)}`);

  // F10 Policy radar detects no sponsorship + security clearance + US citizenship + relocation
  const policies = job.insights.policySignals;
  assert.ok(policies, 'policySignals present');
  assert.equal(policies.sponsorship, 'no');
  assert.equal(policies.visaSponsorship, 'none');
  assert.equal(policies.citizenshipRequired, true);
  assert.ok(policies.clearance && /TS\/SCI|Top Secret|Clearance/i.test(policies.clearance));
  assert.equal(policies.relocation, 'offered');

  // F9 Contacts extracted from description + LinkedIn link
  assert.ok(Array.isArray(job.contacts) && job.contacts.length >= 1);
  assert.ok(
    job.contacts.some(
      (c) =>
        c.email === 'talent@apexstaffing.example.com' ||
        String(c.linkedinUrl || '').includes('linkedin.com/in/jordan-rivera-recruiting'),
    ),
  );

  // F16 Offline Markdown snapshot includes header metadata + body
  assert.match(job.snapshotMarkdown, /# Principal Distributed Systems Engineer/);
  assert.match(job.snapshotMarkdown, /Apex Staffing Partners/);
  assert.match(job.snapshotMarkdown, /Top Secret/);
});

test('extractFeedJobCards discovers multi-card job board listings and stays self-contained (F12)', () => {
  const injectedFeed = Function(`"use strict"; return (${extractFeedJobCards.toString()});`)();
  const makeCard = (href, title, company, location) => {
    const attrs = {};
    const container = {
      setAttribute(k, v) {
        attrs[k] = v;
      },
      querySelector(sel) {
        if (sel.includes('h2')) return { textContent: title };
        if (sel.includes('company')) return { textContent: company };
        if (sel.includes('location')) return { textContent: location };
        return null;
      },
    };
    return {
      href,
      textContent: title,
      getAttribute(name) {
        return name === 'href' ? href : null;
      },
      closest() {
        return container;
      },
      parentElement: container,
      attrs,
    };
  };
  const cardsDom = [
    makeCard('https://boards.greenhouse.io/stripe/jobs/6100100?utm_source=feed', 'Staff Payments Engineer', 'Stripe', 'Remote'),
    makeCard('https://ats.rippling.com/linear/jobs/abc-999', 'Senior Frontend Engineer', 'Linear', 'San Francisco, CA'),
    makeCard('https://boards.greenhouse.io/stripe/jobs/6100100?gh_src=dup', 'Apply', 'Stripe', 'Remote'),
  ];
  const cards = injectedFeed('https://www.linkedin.com/jobs/search/', {
    querySelectorAll(selector) {
      return selector === 'a[href]' ? cardsDom : [];
    },
  });
  assert.equal(cards.length, 2, 'deduplicates canonical job URLs and ignores generic Apply anchors');
  assert.equal(cards[0].ats, 'greenhouse');
  assert.equal(cards[0].externalId, '6100100');
  assert.equal(cards[0].title, 'Staff Payments Engineer');
  assert.equal(cards[0].company, 'Stripe');
  assert.equal(cards[1].ats, 'rippling');
  assert.equal(cards[1].title, 'Senior Frontend Engineer');
});

test('extractJobPage unwraps object posting.identifier and anchors atsFromUrl to hostnames', () => {
  const doc = {
    location: { href: 'https://evil.example/proxy/boards.greenhouse.io/acme/jobs/999' },
    querySelector() {
      return null;
    },
    querySelectorAll(selector) {
      if (selector === 'script[type="application/ld+json"]') {
        return [
          {
            textContent: JSON.stringify({
              '@type': 'JobPosting',
              title: 'Staff Systems Engineer',
              hiringOrganization: { name: 'Example Co' },
              identifier: { '@type': 'PropertyValue', value: 'REQ-4242' },
              description: 'Build distributed systems.',
            }),
          },
        ];
      }
      return [];
    },
  };
  const injectedExtract = Function(`"use strict"; return (${extractJobPage.toString()});`)();
  const job = injectedExtract(doc.location.href, doc);
  assert.equal(job.externalId, 'REQ-4242');
  assert.notEqual(job.externalId, '[object Object]');
  assert.equal(job.ats, 'generic', 'path containing boards.greenhouse.io must not misclassify host');
});

// LinkedIn job-page hardening and hiring-post mode run against a real DOM
// (happy-dom) through the injected, self-contained copy of extractJobPage.
const { Window } = await import('happy-dom');
const injectedExtractJobPage = Function(`"use strict"; return (${extractJobPage.toString()});`)();
const withLinkedInDom = async (url, { title = 'LinkedIn', html = '', setup } = {}, run) => {
  const window = new Window({ url });
  try {
    window.document.title = title;
    window.document.body.innerHTML = html;
    setup?.(window.document);
    return await run(window.document);
  } finally {
    await window.happyDOM.close();
  }
};
const hiringPost = ({ urn, actor, text, extra = '', wrapper = 'data-urn' }) => `
  <div class="feed-shared-update-v2" ${wrapper}="${urn}">
    <div class="update-components-actor"><div class="update-components-actor__container">
      <a class="update-components-actor__meta-link" href="${actor.href}">
        <span class="update-components-actor__title"><span dir="ltr"><span aria-hidden="true">${actor.name}</span><span class="visually-hidden">${actor.name}</span></span><span class="update-components-actor__supplementary-actor-info"> • 2nd</span></span>
        <span class="update-components-actor__description"><span aria-hidden="true">${actor.headline || ''}</span></span>
        <span class="update-components-actor__sub-description"><span aria-hidden="true">${actor.ago || '1d'} • Edited • </span><span class="visually-hidden">ago</span></span>
      </a>
    </div></div>
    <div class="feed-shared-update-v2__description">
      <div class="update-components-text"><span dir="ltr">${text}</span></div>
      <button class="feed-shared-inline-show-more-text__see-more-less-toggle">…more</button>
    </div>
    ${extra}
  </div>`;

test('LinkedIn job page falls back to document.title and reads insight pills, applicants, and hiring team', async () => {
  const html = `
    <div class="job-details-jobs-unified-top-card__tertiary-description-container">
      <span>Austin, TX</span> <span>·</span> <span>2 days ago</span> <span>·</span> <span>Over 100 applicants</span>
    </div>
    <div class="job-details-fit-level-preferences">
      <button><span>$150K/yr - $190K/yr</span></button><button><span>Remote</span></button><button><span>Full-time</span></button>
    </div>
    <div id="job-details"><h2>About the job</h2><p>Build reliable payment services with Go, PostgreSQL and Kubernetes for millions of customers. You will own services end to end.</p></div>
    <div class="job-details-people-who-can-help__section"><h2>Meet the hiring team</h2>
      <div class="hirer-card__hirer-information">
        <a href="/in/sam-manager/?miniProfileUrn=abc"><strong><span aria-hidden="true">Sam Manager</span><span class="visually-hidden">Sam Manager</span></strong> <span>• 2nd</span></a>
        <div class="hirer-card__hirer-job-title">Engineering Manager at Acme Corp</div>
      </div>
    </div>`;
  const job = await withLinkedInDom(
    'https://www.linkedin.com/jobs/view/4012345678/?trackingId=abc',
    { title: '(3) Senior Software Engineer | Acme Corp | LinkedIn', html },
    (doc) => injectedExtractJobPage('https://www.linkedin.com/jobs/view/4012345678/?trackingId=abc', doc),
  );
  assert.equal(job.title, 'Senior Software Engineer');
  assert.equal(job.company, 'Acme Corp');
  assert.equal(job.location, 'Austin, TX');
  assert.ok(job.description.includes('payment services'));
  assert.equal(job.fingerprint, 'linkedin:4012345678');
  assert.equal(job.insights.workplaceType, 'Remote');
  assert.deepEqual(job.insights.employmentTypes, ['Full-time']);
  assert.equal(job.insights.salary.min, 150000);
  assert.equal(job.insights.salary.max, 190000);
  assert.equal(job.insights.salary.unit, 'year');
  assert.ok(job.insights.signals.includes('Compensation from LinkedIn job insight'));
  assert.deepEqual(job.insights.applicants, { count: 100, display: 'Over 100 applicants', qualifier: 'over' });
  assert.equal(job.insights.postingHealth.ageDays, 2);
  const hiringTeam = job.contacts.filter((contact) => contact.name === 'Sam Manager');
  assert.equal(hiringTeam.length, 1, JSON.stringify(job.contacts));
  assert.equal(hiringTeam[0].source, 'linkedin-hiring-team');
  assert.equal(hiringTeam[0].linkedinUrl, 'https://www.linkedin.com/in/sam-manager');
  assert.equal(hiringTeam[0].role, 'Hiring team · Engineering Manager at Acme Corp');
  assert.equal(job.post, null);

  const guest = extractJobPage('https://www.linkedin.com/jobs/view/4012345678/', {
    title: 'Acme Corp hiring Senior Software Engineer in Austin, TX | LinkedIn',
    querySelectorAll: () => [],
    querySelector: () => null,
  });
  assert.equal(guest.title, 'Senior Software Engineer');
  assert.equal(guest.company, 'Acme Corp');
  assert.equal(guest.location, 'Austin, TX');
});

test('LinkedIn post permalink recovers the Greenhouse link from lnkd.in anchor text', async () => {
  const url =
    'https://www.linkedin.com/posts/jane-recruiter_hiring-activity-7234567890123456789-AbCd?utm_source=share&utm_medium=member_desktop';
  const html = hiringPost({
    urn: 'urn:li:activity:7234567890123456789',
    actor: {
      href: 'https://www.linkedin.com/in/jane-recruiter?miniProfileUrn=urn',
      name: 'Jane Recruiter',
      headline: 'Senior Technical Recruiter | Talent Partner',
      ago: '3d',
    },
    text: `We're hiring a Senior Backend Engineer to build our payments platform!<br><br>📍 Austin, TX (Hybrid)<br>💰 $150K-$190K + equity<br><br>Apply here: <a href="https://lnkd.in/gAbC123">boards.greenhouse.io/acme/jobs/4567890</a><br>Questions? Email jane.recruiter@acme.example.com<br><br><a href="https://www.linkedin.com/feed/hashtag/?keywords=hiring"><span aria-hidden="true">hashtag</span>#hiring</a> <a href="https://www.linkedin.com/feed/hashtag/?keywords=golang">hashtag#golang</a>`,
    extra: `<div class="feed-shared-update-v2__comments-container"><article class="comments-comment-entity"><a href="https://www.linkedin.com/in/random-commenter">Random Commenter</a><div class="update-components-text">Great role! See also boards.greenhouse.io/other/jobs/1111111</div></article></div>`,
  });
  const job = await withLinkedInDom(url, { title: 'Jane Recruiter on LinkedIn', html }, (doc) =>
    injectedExtractJobPage(url, doc),
  );
  assert.equal(job.detection.method, 'linkedin-post');
  assert.ok(job.detection.confidence >= 0.82, String(job.detection.confidence));
  assert.equal(job.source, 'LinkedIn post');
  assert.equal(job.ats, 'greenhouse');
  assert.equal(job.externalId, '4567890');
  assert.equal(job.fingerprint, 'greenhouse:4567890');
  assert.equal(job.applyUrl, 'https://boards.greenhouse.io/acme/jobs/4567890');
  assert.equal(job.canonicalUrl, 'https://linkedin.com/feed/update/urn:li:activity:7234567890123456789');
  assert.equal(job.title, 'Senior Backend Engineer');
  assert.equal(job.company, 'Acme');
  assert.equal(job.location, 'Austin, TX (Hybrid)');
  assert.equal(job.insights.workplaceType, 'Hybrid');
  assert.equal(job.insights.salary.min, 150000);
  assert.equal(job.insights.salary.max, 190000);
  assert.ok(job.description.includes('\n'), 'post text keeps its line breaks');
  assert.equal(job.post.kind, 'linkedin-post');
  assert.equal(job.post.url, 'https://www.linkedin.com/feed/update/urn:li:activity:7234567890123456789');
  assert.equal(job.post.author, 'Jane Recruiter');
  assert.equal(job.post.authorHeadline, 'Senior Technical Recruiter | Talent Partner');
  assert.equal(job.post.authorUrl, 'https://www.linkedin.com/in/jane-recruiter');
  assert.equal(job.post.postedAgo, '3d');
  assert.deepEqual(job.post.roles, ['Senior Backend Engineer']);
  assert.deepEqual(job.post.hashtags, ['#hiring', '#golang']);
  assert.ok(job.post.hiringSignals.includes("we're hiring"));
  assert.ok(job.post.hiringSignals.includes('ATS link'));
  assert.ok(!job.post.text.includes('Random Commenter'), 'comments are not post text');
  assert.deepEqual(job.post.links, [
    {
      url: 'https://lnkd.in/gAbC123',
      label: 'boards.greenhouse.io/acme/jobs/4567890',
      ats: 'greenhouse',
      resolvedUrl: 'https://boards.greenhouse.io/acme/jobs/4567890',
      truncated: false,
    },
  ]);
  assert.equal(job.contacts.length, 1, JSON.stringify(job.contacts));
  assert.deepEqual(job.contacts[0], {
    name: 'Jane Recruiter',
    role: 'Senior Technical Recruiter | Talent Partner',
    email: 'jane.recruiter@acme.example.com',
    linkedinUrl: 'https://www.linkedin.com/in/jane-recruiter',
    source: 'linkedin-post-author',
  });
});

test('LinkedIn feed picks the hiring post in view and its embedded job card', async () => {
  const marathon = hiringPost({
    urn: 'urn:li:activity:7111111111111111111',
    actor: { href: '/in/alex-runner', name: 'Alex Runner', headline: 'Engineer at Acme' },
    text: 'Thrilled to share that I just finished my first marathon! Thanks to everyone at Acme for the support.',
  });
  const globex = `<div data-id="urn:li:activity:7222222222222222222">${hiringPost({
    urn: 'urn:li:activity:7222222222222222222',
    actor: { href: 'https://www.linkedin.com/company/globex/posts/?feedView=all', name: 'Globex', headline: '12,345 followers' },
    text: 'Globex is hiring! Join our platform team.',
    extra: `<div class="update-components-entity"><a href="/jobs/view/3999999999/?trackingId=abc"><div class="update-components-entity__title">Staff Platform Engineer</div><div class="update-components-entity__subtitle">Globex · Berlin, Germany (Hybrid)</div></a></div>`,
  })}</div>`;
  const html = marathon + globex;
  const feedUrl = 'https://www.linkedin.com/feed/';
  const setRects = (doc, rects) => {
    const posts = [...doc.querySelectorAll('.feed-shared-update-v2')];
    const outer = doc.querySelector('[data-id]');
    posts[0].getBoundingClientRect = () => rects[0];
    outer.getBoundingClientRect = () => rects[1];
  };

  const job = await withLinkedInDom(feedUrl, { html }, (doc) => injectedExtractJobPage(feedUrl, doc));
  assert.equal(job.detection.method, 'linkedin-post');
  assert.equal(job.post.author, 'Globex');
  assert.equal(job.post.authorUrl, 'https://www.linkedin.com/company/globex');
  assert.equal(job.canonicalUrl, 'https://linkedin.com/feed/update/urn:li:activity:7222222222222222222');
  assert.equal(job.ats, 'linkedin');
  assert.equal(job.externalId, '3999999999');
  assert.equal(job.fingerprint, 'linkedin:3999999999');
  assert.equal(job.applyUrl, 'https://linkedin.com/jobs/view/3999999999');
  assert.equal(job.title, 'Staff Platform Engineer');
  assert.equal(job.company, 'Globex');
  assert.equal(job.location, 'Berlin, Germany (Hybrid)');
  assert.ok(job.post.hiringSignals.includes('LinkedIn job card'));
  assert.ok(job.detection.confidence >= 0.82);
  assert.equal(job.contacts.length, 0, 'a company page author is not a person contact');

  const scrolledPast = await withLinkedInDom(
    feedUrl,
    {
      html,
      setup: (doc) =>
        setRects(doc, [
          { top: 0, bottom: 700, height: 700 },
          { top: 690, bottom: 1400, height: 710 },
        ]),
    },
    (doc) => injectedExtractJobPage(feedUrl, doc),
  );
  assert.equal(scrolledPast.post, null, 'a hiring post barely peeking into view is not chosen');
  assert.ok(scrolledPast.detection.confidence <= 0.4);
  assert.equal(scrolledPast.externalId, '');
  assert.equal(scrolledPast.company, '');
  assert.equal(scrolledPast.description, '');
  assert.equal(scrolledPast.canonicalUrl, 'https://linkedin.com/feed');

  const inView = await withLinkedInDom(
    feedUrl,
    {
      html,
      setup: (doc) =>
        setRects(doc, [
          { top: -400, bottom: 300, height: 700 },
          { top: 300, bottom: 1010, height: 710 },
        ]),
    },
    (doc) => injectedExtractJobPage(feedUrl, doc),
  );
  assert.equal(inView.externalId, '3999999999');

  const selected = await withLinkedInDom(
    feedUrl,
    {
      html,
      setup: (doc) => {
        const textNode = doc.querySelector('.update-components-text span').firstChild;
        doc.getSelection = () => ({ toString: () => 'first marathon', rangeCount: 1, anchorNode: textNode });
      },
    },
    (doc) => injectedExtractJobPage(feedUrl, doc),
  );
  assert.equal(selected.post.author, 'Alex Runner', 'a selection inside a post wins');
  assert.equal(selected.post.hiring, false);
  assert.ok(selected.detection.confidence <= 0.4);
});

test('LinkedIn post without hiring signals stays a low-confidence non-job', async () => {
  const url = 'https://www.linkedin.com/feed/update/urn:li:activity:7333333333333333333/';
  const html = hiringPost({
    urn: 'urn:li:activity:7333333333333333333',
    actor: { href: '/in/pat-engineer', name: 'Pat Engineer', headline: 'Staff Engineer at Globex' },
    text: "Excited to share that I've started a new position as Staff Engineer at Globex!",
  });
  const job = await withLinkedInDom(url, { html }, (doc) => injectedExtractJobPage(url, doc));
  assert.equal(job.detection.method, 'linkedin-post');
  assert.ok(job.detection.confidence <= 0.4);
  assert.equal(job.post.hiring, false);
  assert.deepEqual(job.post.hiringSignals, []);
  assert.equal(job.ats, 'linkedin');
  assert.equal(job.externalId, '');
  assert.equal(job.canonicalUrl, 'https://linkedin.com/feed/update/urn:li:activity:7333333333333333333');
  assert.deepEqual(job.insights.skills, []);
  assert.equal(job.insights.salary.display, '');
});

test('LinkedIn post with only an lnkd.in link is identified by its permalink from feed or permalink', async () => {
  const urn = 'urn:li:activity:7444444444444444444';
  const html = hiringPost({
    urn,
    actor: { href: '/in/dana-design', name: 'Dana Design', headline: 'Design Lead at Initech' },
    text: `We're hiring a Product Designer in London, UK!<br>Apply: <a href="https://lnkd.in/dXyZ987">lnkd.in/dXyZ987</a> #hiring`,
  });
  const feedUrl = 'https://www.linkedin.com/feed/';
  const permalinkUrl = `https://www.linkedin.com/feed/update/${urn}/?utm_source=share`;
  const fromFeed = await withLinkedInDom(feedUrl, { html }, (doc) => injectedExtractJobPage(feedUrl, doc));
  const fromPermalink = await withLinkedInDom(permalinkUrl, { html }, (doc) =>
    injectedExtractJobPage(permalinkUrl, doc),
  );
  for (const job of [fromFeed, fromPermalink]) {
    assert.equal(job.canonicalUrl, `https://linkedin.com/feed/update/${urn}`);
    assert.equal(job.ats, 'linkedin');
    assert.equal(job.externalId, '');
    assert.match(job.fingerprint, /^url:/);
    assert.equal(job.title, 'Product Designer');
    assert.equal(job.company, 'Initech');
    assert.equal(job.location, 'London, UK');
    assert.equal(job.detection.confidence, 0.72);
    assert.deepEqual(job.post.links, [
      { url: 'https://lnkd.in/dXyZ987', label: 'lnkd.in/dXyZ987', ats: 'generic', resolvedUrl: '', truncated: false },
    ]);
  }
  assert.equal(fromFeed.fingerprint, fromPermalink.fingerprint);
  assert.notEqual(fromFeed.url, fromFeed.canonicalUrl, 'the raw /feed/ URL is never the identity');
});

test('LinkedIn post with a truncated ATS link keeps the lnkd.in redirect as the apply URL', async () => {
  const url = 'https://www.linkedin.com/feed/update/urn:li:activity:7555555555555555555/';
  const html = hiringPost({
    urn: 'urn:li:activity:7555555555555555555',
    actor: { href: '/in/lee-lead', name: 'Lee Lead', headline: 'Engineering Manager @ Hooli | Hiring' },
    text: `Open roles: Senior iOS Engineer, Staff Data Scientist and Engineering Manager<br>Apply via <a href="https://lnkd.in/eQwErTy">https://jobs.lever.co/hooli/1a2b3c4d-aaaa-bbbb…</a>`,
  });
  const job = await withLinkedInDom(url, { html }, (doc) => injectedExtractJobPage(url, doc));
  assert.equal(job.ats, 'lever');
  assert.equal(job.applyUrl, 'https://lnkd.in/eQwErTy');
  assert.equal(job.company, 'Hooli');
  assert.deepEqual(job.post.roles, ['Senior iOS Engineer', 'Staff Data Scientist', 'Engineering Manager']);
  assert.equal(job.post.links[0].truncated, true);
});

test('injected extractor strips candidate, code, cv, and resume params just like canonicalizeJobUrl', async () => {
  const dirtyUrl =
    'https://jobs.example.com/roles/123?ref=job-board&candidate=abc&code=oauth123&cv=v2&resume=r1';
  const expected = 'https://jobs.example.com/roles/123?ref=job-board';
  assert.equal(canonicalizeJobUrl(dirtyUrl), expected);
  const job = await withLinkedInDom(
    dirtyUrl,
    { html: '<h1>Staff Engineer</h1><p>Remote role</p>' },
    (doc) => injectedExtractJobPage(dirtyUrl, doc),
  );
  assert.equal(job.canonicalUrl, expected);
});
