globalThis.LinearJobPopupInsights = function createPopupInsights(ctx) {
  const {
    extensionApi,
    kit,
    elements,
    state,
    INTEL_SECTION_IDS,
    send,
    withBusy,
    setStatus,
    openApp,
    openSection,
    appendFact,
    getCandidateSkills,
    normalizeInsights,
    statusLabel,
    isTrackedStatus,
    currentJobKey,
    learnOrigin,
    learnUrlAvailable,
    learnSkillUrl,
    render: renderPopup,
    clickIfEnabled,
    setIntelLoadedFor,
  } = ctx;

  // null = show the pay exactly as posted until the user picks a period.
  let salaryPeriod = null;
  let catalogRequestId = 0;
  let jobFitRequestId = 0;
  let jobFitKey = '';

  function plausibleJob(job) {
    if (!job || !cleanText(job.title, 160)) return false;
    const confidence = Number(job.detection?.confidence);
    return !(Number.isFinite(confidence) && confidence < 0.5);
  }

  // The page identity a catalog answer (and any link made from it) belongs to.
  function catalogIdentity(job) {
    return [
      cleanText(job?.canonicalUrl || job?.url, 400),
      cleanText(job?.applyUrl, 2000),
      cleanText(job?.title, 160).toLowerCase(),
      cleanText(job?.company, 160).toLowerCase(),
      cleanText(job?.location, 160).toLowerCase(),
    ].join('|');
  }

  function renderSkillsAndGaps(skills) {
    elements.skills.replaceChildren();
    if (elements.matchedSkills) elements.matchedSkills.replaceChildren();
    if (elements.missingSkills) elements.missingSkills.replaceChildren();
    if (!skills.length) {
      state.skillMatch = null;
      elements.skillsGroup.hidden = true;
      return;
    }
    elements.skillsGroup.hidden = false;

    const candidateSkills = getCandidateSkills();
    const hasProfile = candidateSkills.length > 0;
    const candidateSet = new Set(
      candidateSkills.map((s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')),
    );

    const matched = [];
    const missing = [];
    for (const skill of skills) {
      const norm = skill.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (candidateSet.has(norm)) matched.push(skill);
      else missing.push(skill);
    }

    state.skillMatch = hasProfile ? { matched: matched.length, total: skills.length } : null;
    if (elements.skillsProfileHint) elements.skillsProfileHint.hidden = hasProfile;
    if (!hasProfile) {
      matched.length = 0;
      missing.length = 0;
    }
    if (elements.matchedSkillsGroup) {
      elements.matchedSkillsGroup.hidden = matched.length === 0;
      for (const skill of matched) {
        const item = document.createElement('span');
        item.className = 'skill matched';
        item.textContent = skill;
        elements.matchedSkills.append(item);
      }
    }

    if (elements.missingSkillsGroup) {
      elements.missingSkillsGroup.hidden = missing.length === 0;
      const practice = learnUrlAvailable(learnSkillUrl('x'));
      for (const skill of missing) {
        const item = document.createElement(practice ? 'button' : 'span');
        item.className = 'skill missing';
        item.textContent = skill;
        if (practice) {
          item.type = 'button';
          item.title = `Look up ${skill} in the LinearBits Tech Encyclopedia`;
          item.addEventListener('click', () =>
            extensionApi.tabs.create({ url: learnSkillUrl(skill) }).catch?.(() => {}),
          );
        }
        elements.missingSkills.append(item);
      }
    }

    const total = skills.length;
    const pct = total ? Math.round((matched.length / total) * 100) : 0;
    if (elements.skillsMatchBadge) {
      elements.skillsMatchBadge.textContent = hasProfile
        ? `${matched.length}/${total} on profile`
        : `${total} skill${total === 1 ? '' : 's'}`;
      elements.skillsMatchBadge.className = `pill${hasProfile ? (pct >= 70 ? ' good' : pct >= 40 ? ' warn' : ' danger') : ''}`;
    }
    if (elements.skillMeter) {
      elements.skillMeter.hidden = !hasProfile;
      if (elements.skillMeterFill?.style) elements.skillMeterFill.style.width = `${pct}%`;
    }
    // Matched and missing chips already list every skill once a profile is known.
    if (hasProfile) return;

    for (const skill of skills.slice(0, 8)) {
      const item = document.createElement('span');
      item.className = 'skill';
      item.textContent = skill;
      elements.skills.append(item);
    }
    if (skills.length > 8) {
      const more = document.createElement('span');
      more.className = 'skill';
      more.textContent = `+${skills.length - 8}`;
      elements.skills.append(more);
    }
  }

  function renderPostingHealth(
    job,
    catalog = state.catalogKey === catalogIdentity(job) ? state.catalog : null,
  ) {
    if (!elements.postingHealthCard) return;
    elements.postingHealthCard.hidden = !plausibleJob(job);
    if (!plausibleJob(job)) return;
    const rating = kit.ratePosting(
      job,
      catalog || (state.settings?.connected ? { checking: true } : { disconnected: true }),
    );
    elements.postingHealthBadge.textContent = `${rating.score === null ? '—' : `${rating.score}/100`} · ${rating.label}`;
    elements.postingHealthBadge.className = `pill ${rating.level === 'high' ? 'danger' : rating.level === 'caution' ? 'warn' : rating.level === 'supported' ? 'good' : ''}`;
    elements.postingHealthSummary.textContent = `${rating.summary} ${rating.checked}/${rating.total} evidence areas covered.`;
    elements.postingHealthFlags.replaceChildren();
    const priority = { warning: 0, positive: 1, neutral: 2, unknown: 3 };
    for (const factor of [...rating.factors].sort((a, b) => priority[a.tone] - priority[b.tone])) {
      const row = document.createElement('li');
      row.className = 'rating-factor';
      row.dataset.tone = factor.tone;
      const title = document.createElement('strong');
      title.textContent = `${factor.tone === 'warning' ? '⚠ ' : factor.tone === 'positive' ? '✓ ' : ''}${factor.title}`;
      const detail = document.createElement('span');
      detail.textContent = factor.detail;
      const source = document.createElement('small');
      source.textContent = factor.source;
      row.append(title, detail, source);
      elements.postingHealthFlags.append(row);
    }
  }

  function renderPolicyRadar(job) {
    const policy = job?.insights?.policySignals;
    if (!elements.policyRadarCard) return;
    if (!job || !policy || typeof policy !== 'object') {
      elements.policyRadarCard.hidden = true;
      return;
    }
    elements.policyRadarCard.hidden = false;
    elements.policyRadarFacts.replaceChildren();
    const spLabel =
      policy.sponsorship === 'yes'
        ? 'Available'
        : policy.sponsorship === 'no'
          ? 'Not offered'
          : 'Unspecified';
    appendFact('Sponsorship', spLabel, elements.policyRadarFacts);
    if (policy.clearance && policy.clearance !== 'none') {
      appendFact('Clearance', policy.clearance.toUpperCase(), elements.policyRadarFacts);
    }
    if (policy.remoteRestriction) {
      appendFact('Location rule', policy.remoteRestriction, elements.policyRadarFacts);
    }
    const needsVisa = state.bootstrap?.profileSummary?.requiresSponsorship === true;
    const dealbreaker =
      (needsVisa && policy.sponsorship === 'no') ||
      (policy.clearance && policy.clearance !== 'none' && policy.citizenshipRequired);
    elements.policyRadarBadge.textContent = dealbreaker ? 'Mismatch Alert' : 'Clear';
    elements.policyRadarBadge.className = `pill ${dealbreaker ? 'danger' : 'good'}`;
    if (elements.policyRadarAlert) {
      elements.policyRadarAlert.hidden = !dealbreaker;
      elements.policyRadarAlert.textContent = dealbreaker
        ? 'This posting conflicts with your sponsorship or citizenship eligibility settings in Linear Job.'
        : '';
    }
  }

  function renderSalaryPeriod(job) {
    const salary = job?.insights?.salary || job?.salary;
    const postedUnit = ['year', 'month', 'hour'].includes(String(salary?.unit || '').toLowerCase())
      ? String(salary.unit).toLowerCase()
      : 'year';
    const shownPeriod = salaryPeriod || postedUnit;
    const group = elements.salaryCard?.querySelector?.('.seg-mini');
    if (group) group.hidden = !kit.salaryInPeriod(salary, 'year');
    for (const button of group?.children || []) {
      const active = button.dataset?.period === shownPeriod;
      button.classList?.toggle('active', active);
      button.setAttribute?.('aria-pressed', String(active));
    }
    if (!salaryPeriod) return;
    const converted = kit.salaryInPeriod(salary, salaryPeriod);
    if (!converted) return;
    const currency = converted.currency || 'USD';
    const min = converted.min === null ? '' : compactMoney(converted.min, currency);
    const max = converted.max === null ? '' : compactMoney(converted.max, currency);
    const range = min && max && min !== max ? `${min}–${max}` : min || max;
    if (range) elements.salaryDisplay.textContent = `${range}${converted.suffix}`;
  }

  function renderSalaryCard(job) {
    const breakdown = normalizeSalaryBreakdown(job?.insights?.salary || job?.salary);
    if (!breakdown || (!breakdown.raw && !breakdown.annual && !breakdown.hourly)) {
      elements.salaryCard.hidden = true;
      return;
    }
    elements.salaryCard.hidden = false;
    elements.salaryDisplay.textContent = breakdown.raw || breakdown.annual || breakdown.hourly;
    elements.salaryNormalized.textContent = breakdown.normalizedDetail || '';
    elements.salaryTransparency.textContent = breakdown.isDisclosed ? 'Disclosed' : 'Estimated';
    renderSalaryPeriod(job);
  }

  function updateCompanyFavicon(job) {
    const domain =
      job?.companyDomain ||
      (job?.url
        ? (() => {
            try {
              return new URL(job.url).hostname.replace(/^www\./, '');
            } catch {
              return '';
            }
          })()
        : '');
    const words = cleanText(job?.company, 60)
      .split(/[\s&,.-]+/)
      .filter(Boolean);
    const initials = (
      words.length > 1 ? `${words[0][0]}${words[1][0]}` : (words[0] || 'L').slice(0, 2)
    ).toUpperCase();
    elements.companyAvatar.textContent = initials;
    const badge = elements.companyAvatar.parentElement;
    if (badge?.dataset) badge.dataset.hue = companyHue(job?.company);

    if (!domain || domain.includes('localhost') || domain.includes('127.0.0.1')) {
      elements.companyFavicon.hidden = true;
      elements.companyAvatar.hidden = false;
      return;
    }
    // Chrome's own favicon cache: the company domain never leaves the browser.
    // On a job board (LinkedIn, Greenhouse) the page icon is the board's, so the
    // colored initials stand in for the company instead.
    let pageHost = '';
    try {
      pageHost = new URL(job?.url || '').hostname.replace(/^www\./, '');
    } catch {
      // No page URL.
    }
    const boardPage = job?.companyDomain && pageHost && !pageHost.endsWith(job.companyDomain);
    if (boardPage) {
      elements.companyFavicon.hidden = true;
      elements.companyAvatar.hidden = false;
      return;
    }
    const pageUrl = job?.url || `https://${domain}/`;
    const faviconUrl = extensionApi?.runtime?.getURL?.(
      `/_favicon/?pageUrl=${encodeURIComponent(pageUrl)}&size=64`,
    );
    if (!faviconUrl) {
      elements.companyFavicon.hidden = true;
      elements.companyAvatar.hidden = false;
      return;
    }
    elements.companyFavicon.src = faviconUrl;
    elements.companyFavicon.hidden = false;
    elements.companyAvatar.hidden = true;
    elements.companyFavicon.onerror = () => {
      elements.companyFavicon.hidden = true;
      elements.companyAvatar.hidden = false;
    };
  }

  function renderDetectedContacts(job) {
    if (!elements.detectedContactsList) return;
    elements.detectedContactsList.replaceChildren();
    const contacts = Array.isArray(job?.contacts) ? job.contacts : [];
    for (const c of contacts) {
      const row = document.createElement('div');
      row.className = 'list-row';
      const copy = document.createElement('span');
      copy.textContent = [c.name, c.role, c.email].filter(Boolean).join(' · ');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-soft btn-sm';
      btn.textContent = 'Clip';
      btn.addEventListener('click', () => {
        elements.contactNameInput.value = c.name || '';
        elements.contactRoleInput.value = c.role || '';
        elements.contactEmailInput.value = c.email || '';
        elements.contactLinkedinInput.value = c.linkedinUrl || '';
        elements.clipContactBtn.click();
      });
      row.append(copy, btn);
      elements.detectedContactsList.append(row);
    }
  }

  function renderHeroChips(job, insights, deadline) {
    if (!elements.heroChips) return;
    elements.heroChips.replaceChildren();
    if (!job) return;
    const chips = [];
    if (insights.workplaceType) chips.push({ text: cleanText(insights.workplaceType, 24) });
    const pay = compactSalary(job);
    if (pay) chips.push({ text: pay });
    if (insights.seniority) chips.push({ text: cleanText(insights.seniority, 24) });
    if (deadline && !(deadline.warning && deadline.days <= 3)) {
      chips.push(
        deadline.days <= 14
          ? { text: `${deadline.days}d left`, tone: 'warn', title: `Apply by ${deadline.dateLabel}` }
          : {
              text: `Due ${deadline.dateLabel.replace(/,\s*\d{4}$/, '')}`,
              title: deadline.dateLabel,
            },
      );
    }
    if (chips.length < 4 && insights.employmentTypes[0]) {
      chips.push({ text: cleanText(insights.employmentTypes[0], 20) });
    }
    for (const chip of chips.slice(0, 4)) {
      const el = document.createElement('span');
      el.className = `hchip${chip.tone ? ` ${chip.tone}` : ''}`;
      el.textContent = chip.text;
      if (chip.title) el.title = chip.title;
      elements.heroChips.append(el);
    }
    if (elements.paySummary) elements.paySummary.textContent = pay;
  }

  function fitScore() {
    if (Number.isFinite(state.matchScore)) {
      return {
        value: state.matchScore,
        label: state.atsScored ? (state.atsEstimate ? 'Est.' : 'ATS') : 'Fit',
      };
    }
    if (state.skillMatch?.total) {
      return {
        value: Math.round((state.skillMatch.matched / state.skillMatch.total) * 100),
        label: 'Skills',
      };
    }
    return null;
  }

  function renderRoleEmptyState() {
    const hasJob = Boolean(state.job);
    if (elements.roleEmpty) elements.roleEmpty.hidden = hasJob;
    for (const id of INTEL_SECTION_IDS) {
      if (elements[id]) elements[id].hidden = !hasJob;
    }
    if (!hasJob && elements.insightsPanel) elements.insightsPanel.hidden = true;
  }

  function renderFitRing() {
    if (!elements.fitRing) return;
    const fit = state.job ? fitScore() : null;
    elements.fitRing.hidden = !fit;
    if (!fit) return;
    const value = Math.max(0, Math.min(100, Math.round(fit.value)));
    elements.fitRingValue.textContent = String(value);
    elements.fitRingLabel.textContent = fit.label;
    elements.fitRingArc.setAttribute('stroke-dasharray', `${value} 100`);
    elements.fitRing.dataset.tone =
      value >= 75 ? 'good' : value >= 50 ? '' : value >= 35 ? 'warn' : 'bad';
    elements.fitRing.setAttribute(
      'aria-label',
      `${fit.label} score ${value} of 100. Open ATS scoring.`,
    );
  }

  function renderCompanyResearch(job) {
    if (!elements.companyResearchLinks) return;
    const links = kit.researchLinks(job?.company);
    elements.companyResearch.hidden = links.length === 0;
    elements.companyResearchLinks.replaceChildren();
    for (const link of links) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn-xs';
      button.textContent = link.label;
      button.title = `Search ${link.label} for ${cleanText(job?.company, 60)}`;
      button.addEventListener('click', () => extensionApi.tabs.create({ url: link.url }));
      elements.companyResearchLinks.append(button);
    }
  }

  function renderInsights(job) {
    const insights = normalizeInsights(job);
    const deadline = deadlineInfo(insights.validThrough);
    elements.insightFacts.replaceChildren();
    elements.signals.replaceChildren();

    appendFact('Type', insights.employmentTypes.join(' · '));
    appendFact('Workplace', insights.workplaceType);
    appendFact('Level', insights.seniority);
    appendFact('Salary', insights.salary);
    appendFact('Deadline', deadline?.dateLabel || '');
    appendFact(
      'Match',
      state.matchScore === null
        ? ''
        : `${state.matchScore}%${state.matchVerdict ? ` (${state.matchVerdict})` : ''}`,
    );

    elements.completenessGroup.hidden = insights.completeness === null;
    if (insights.completeness !== null) {
      elements.completeness.value = insights.completeness;
      elements.completenessText.textContent = `${insights.completeness}% complete`;
    }

    renderSkillsAndGaps(insights.skills);
    renderPostingHealth(job);
    renderPolicyRadar(job);
    renderDetectedContacts(job);

    elements.signalsGroup.hidden = insights.signals.length === 0;
    for (const signal of insights.signals) {
      const item = document.createElement('li');
      item.textContent = signal;
      elements.signals.append(item);
    }

    const factCount = elements.insightFacts.childElementCount;
    const hasInsights =
      factCount > 0 ||
      insights.completeness !== null ||
      insights.skills.length > 0 ||
      insights.signals.length > 0;
    elements.insightsPanel.hidden = !hasInsights;
    elements.insightsSummary.textContent = state.skillMatch
      ? `${state.skillMatch.matched}/${state.skillMatch.total} skills`
      : insights.skills.length
        ? `${insights.skills.length} skills`
        : insights.completeness !== null
          ? `${insights.completeness}% complete`
          : '';
    renderHeroChips(job, insights, deadline);
    renderFitRing();
    renderRoleEmptyState();
    if (elements.contactsSummary) {
      const count = Array.isArray(job?.contacts) ? job.contacts.length : 0;
      elements.contactsSummary.textContent = count ? `${count} found` : '';
    }

    // Upcoming deadlines live in the hero chips; the banner is kept for the last three days.
    elements.deadlineAlert.hidden = !(deadline?.warning && deadline.days <= 3);
    elements.deadlineAlert.textContent = deadline?.warning || '';
    elements.deadlineAlert.className = `deadline${deadline?.tone === 'danger' ? ' danger' : ''}`;

    if (insights.readingTime && elements.readTimeBadge) {
      elements.readTimeBadge.hidden = false;
      elements.readTimeBadge.textContent =
        insights.readingTime.display || `${insights.readingTime.minutes}m read`;
    } else if (elements.readTimeBadge) {
      elements.readTimeBadge.hidden = true;
    }

    if (insights.complexity && elements.complexityBadge) {
      elements.complexityBadge.hidden = false;
      const lvl = insights.complexity.level || 'Moderate';
      const cnt = insights.complexity.requirementsCount || 0;
      elements.complexityBadge.textContent = `${lvl} reqs${cnt ? ` (${cnt})` : ''}`;
    } else if (elements.complexityBadge) {
      elements.complexityBadge.hidden = true;
    }

    renderSalaryCard(job);
    renderCompanyResearch(job);
    updateCompanyFavicon(job);

    return deadline;
  }

  function nextActionDetails(deadline) {
    if (!state.job) {
      return {
        action: 'rescan',
        label: 'No job detected yet',
        hint: 'Rescan after the job page finishes loading.',
        button: 'Rescan',
      };
    }
    if (!state.settings.connected) {
      return {
        action: 'settings',
        label: 'Connect to sync safely',
        hint: 'Pair in 1 click or add a revocable connection token.',
        button: 'Connect',
      };
    }
    const deadlineHint =
      deadline?.days >= 0 && deadline.days <= 14
        ? ` ${deadline.days === 0 ? 'Due today.' : `${deadline.days} days left.`}`
        : '';
    if (deadline?.days < 0 && state.currentStatus === 'untracked') {
      return {
        action: 'rescan',
        label: 'Verify this posting',
        hint: 'Its listed closing date has passed. Rescan before saving it.',
        button: 'Rescan',
      };
    }
    if (state.currentStatus === 'untracked') {
      return {
        action: 'save',
        label: 'Save this role',
        hint: `Keep the source and status together.${deadlineHint}`,
        button: 'Save',
      };
    }
    if (state.currentStatus === 'saved') {
      return {
        action: 'applied',
        label: 'Mark it applied when finished',
        hint: `Update your pipeline after you submit.${deadlineHint}`,
        button: 'Mark applied',
      };
    }
    return {
      action: 'openApp',
      label: 'Review your application pipeline',
      hint: `This role is already recorded as ${statusLabel(state.currentStatus, false).toLowerCase()}.`,
      button: 'Open',
    };
  }

  function updateNextAction(deadline = deadlineInfo(normalizeInsights(state.job).validThrough)) {
    const details = nextActionDetails(deadline);
    state.nextAction = details.action;
    elements.nextLabel.textContent = details.label;
    elements.nextHint.textContent = details.hint;
    elements.nextAction.textContent = details.button;
    elements.nextAction.setAttribute('aria-label', details.label);
    elements.nextAction.disabled = state.busy || (!details.action && !state.job);
    const inline = details.action === 'save' || details.action === 'applied';
    elements.nextAction.hidden = inline;
    elements.save.classList.toggle('is-next', details.action === 'save');
    elements.applied.classList.toggle('is-next', details.action === 'applied');
  }

  async function checkDuplicate(job) {
    if (!job?.title || !job?.company) {
      elements.duplicateAlert.hidden = true;
      return;
    }
    try {
      const res = await send('checkDuplicate', { job });
      if (res?.duplicate && res.existingJob) {
        elements.duplicateAlert.hidden = false;
        const ex = res.existingJob;
        elements.duplicateAlert.textContent = `Previously tracked: "${ex.title}" at ${ex.company} (${statusLabel(ex.status, false)}).`;
      } else {
        elements.duplicateAlert.hidden = true;
      }
    } catch {
      elements.duplicateAlert.hidden = true;
    }
  }

  function renderPostStrip(job) {
    const strip = elements.postStrip;
    if (!strip) return;
    const post = job?.post && typeof job.post === 'object' ? job.post : null;
    const author = cleanText(post?.author, 120);
    if (!post || !author) {
      strip.hidden = true;
      return;
    }
    strip.hidden = false;
    const words = author.split(/\s+/).filter(Boolean);
    elements.postAvatar.textContent = (
      words.length > 1 ? `${words[0][0]}${words.at(-1)[0]}` : author.slice(0, 2)
    ).toUpperCase();
    elements.postAuthor.textContent = author;
    elements.postHeadline.textContent = [
      cleanText(post.authorHeadline, 140),
      cleanText(post.postedAgo, 30),
    ]
      .filter(Boolean)
      .join(' · ');
    const postUrl = sanitizeJobUrl(post.url || '');
    elements.postOpen.hidden = !postUrl;
    if (postUrl) elements.postOpen.href = postUrl;
    const roles = (Array.isArray(post.roles) ? post.roles : [])
      .map((role) => cleanText(typeof role === 'string' ? role : role?.title, 90))
      .filter(Boolean)
      .slice(0, 5);
    elements.postRoles.replaceChildren();
    elements.postRoles.hidden = roles.length < 2;
    if (roles.length < 2) return;
    for (const role of roles) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'post-role';
      chip.textContent = role;
      chip.setAttribute('aria-pressed', String(role === cleanText(job.title, 90)));
      chip.addEventListener('click', () => {
        if (!state.job || role === state.job.title) return;
        state.job = { ...state.job, title: role, catalogJobId: '' };
        renderPopup({ job: state.job });
        setStatus(`Switched to ${role}.`, 'ok', { quiet: true });
      });
      elements.postRoles.append(chip);
    }
  }

  function hideCatalog() {
    catalogRequestId += 1;
    jobFitRequestId += 1;
    jobFitKey = '';
    state.jobFit = null;
    state.catalog = null;
    state.catalogKey = '';
    if (elements.catalogMatch) elements.catalogMatch.hidden = true;
  }

  function catalogFactChip(text, kind = '') {
    const chip = document.createElement('span');
    chip.className = `catalog-fact${kind ? ` ${kind}` : ''}`;
    chip.textContent = text;
    return chip;
  }

  function catalogSalary(job) {
    const min = safeNumber(job?.salaryMin);
    const max = safeNumber(job?.salaryMax);
    if (min === null && max === null) return '';
    const currency = cleanText(job.salaryCurrency, 3) || 'USD';
    const range = [min, max]
      .filter((value) => value !== null)
      .map((value) => formatMoney(value, currency))
      .join('–');
    const period = cleanText(job.salaryPeriod, 12).toLowerCase();
    return period && period !== 'year' && period !== 'annual' ? `${range}/${period}` : range;
  }

  function linkCatalogJob(id, label) {
    if (!state.job || !id) return;
    state.job = { ...state.job, catalogJobId: id, catalogFor: catalogIdentity(state.job) };
    setStatus(
      isTrackedStatus(state.currentStatus)
        ? `Linked to ${label}. It applies on your next save or stage change.`
        : `Linked to ${label}. Save to add it to your pipeline.`,
      'ok',
    );
  }

  function renderCatalog(result, job) {
    const card = elements.catalogMatch;
    const summary = kit.catalogSummary(result);
    state.catalog = result && typeof result === 'object' ? result : null;
    renderPostingHealth(job, result);
    if (summary.state === 'hidden') {
      card.hidden = true;
      return;
    }
    card.hidden = false;
    card.dataset.state = summary.closed ? 'possible' : summary.state;
    elements.catalogTitle.textContent = summary.title;
    elements.catalogHint.textContent = summary.hint;
    const matchJob = result?.job && typeof result.job === 'object' ? result.job : null;
    const matchId = cleanText(matchJob?.id, 64);
    const confident = summary.state === 'matched' && matchId;
    if (confident && state.job && !state.job.catalogJobId) {
      state.job = { ...state.job, catalogJobId: matchId, catalogFor: catalogIdentity(state.job) };
    }

    elements.catalogOpen.hidden = !matchId || summary.state !== 'matched';
    elements.catalogOpen.onclick = matchId
      ? () => openApp(`/search?job=${encodeURIComponent(matchId)}`).catch(() => {})
      : null;

    const facts = elements.catalogFacts;
    facts.replaceChildren();
    if (confident) {
      const pageInsights = normalizeInsights(job);
      const salary = catalogSalary(matchJob);
      if (salary && !pageInsights.salary) facts.append(catalogFactChip(salary, 'is-new'));
      const mode = cleanText(matchJob.workMode, 24);
      if (mode && !pageInsights.workplaceType) facts.append(catalogFactChip(mode, 'is-new'));
      const seniority = cleanText(matchJob.seniority, 24);
      if (seniority && !pageInsights.seniority) facts.append(catalogFactChip(seniority, 'is-new'));
      const source = cleanText(matchJob.source, 24);
      if (source) facts.append(catalogFactChip(`via ${source}`));
      const applyUrl = summary.closed ? '' : sanitizeJobUrl(matchJob.applyUrl || '');
      const here = sanitizeJobUrl(job?.canonicalUrl || job?.url || '');
      if (applyUrl && applyUrl !== here) {
        const link = document.createElement('a');
        link.className = 'catalog-fact is-link';
        link.href = applyUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Employer apply page ↗';
        facts.append(link);
      }
    }
    const fit = state.jobFit;
    if (fit && typeof fit === 'object') {
      if (fit.matched && typeof fit.score === 'number') {
        facts.append(catalogFactChip(`Fit ${Math.round(fit.score)}%`, 'is-new'));
      }
      if (fit.recommendedResumeTitle) {
        facts.append(catalogFactChip(`Best résumé: ${cleanText(fit.recommendedResumeTitle, 40)}`));
      }
      if (Number(fit.warmContactsCount) > 0) {
        facts.append(
          catalogFactChip(
            fit.warmContactsCount === 1
              ? '1 warm referral'
              : `${fit.warmContactsCount} warm referrals`,
            'is-new',
          ),
        );
      }
      if (fit.reapplyConflict) {
        const days = Number(fit.reapplyConflict.daysRemaining || 0);
        facts.append(
          catalogFactChip(
            days > 0 ? `Re-apply cooldown: ${days}d left` : 'Recently applied to employer',
          ),
        );
      }
      if (Array.isArray(fit.missingSkills) && fit.missingSkills.length > 0) {
        facts.append(catalogFactChip(`Gaps: ${fit.missingSkills.slice(0, 3).join(', ')}`));
      }
    }
    facts.hidden = facts.childElementCount === 0;

    const list = elements.catalogCandidates;
    list.replaceChildren();
    const candidates =
      summary.state === 'possible'
        ? (Array.isArray(result?.candidates) && result.candidates.length
            ? result.candidates
            : matchJob
              ? [matchJob]
              : []
          ).slice(0, 3)
        : [];
    const linkButtons = [];
    for (const candidate of candidates) {
      const id = cleanText(candidate?.id, 64);
      if (!id) continue;
      const item = document.createElement('li');
      const copy = document.createElement('span');
      copy.className = 'catalog-cand';
      const name = document.createElement('strong');
      name.textContent = cleanText(candidate.title, 120) || 'Untitled role';
      const meta = document.createElement('span');
      meta.textContent = [cleanText(candidate.location, 60), kit.agoLabel(candidate.postedAt)]
        .filter(Boolean)
        .join(' · ');
      copy.append(name, meta);
      const use = document.createElement('button');
      use.type = 'button';
      use.className = 'btn btn-xs';
      const linked = () => state.job?.catalogJobId === id;
      use.textContent = linked() ? 'Linked' : 'Link';
      use.setAttribute('aria-pressed', String(linked()));
      use.addEventListener('click', () => {
        linkCatalogJob(id, cleanText(candidate.title, 80) || 'that job');
        for (const button of linkButtons) {
          button.textContent = 'Link';
          button.setAttribute('aria-pressed', 'false');
        }
        use.textContent = 'Linked';
        use.setAttribute('aria-pressed', 'true');
      });
      linkButtons.push(use);
      item.append(copy, use);
      list.append(item);
    }
    list.hidden = list.childElementCount === 0;

    const roles = elements.catalogRoles;
    roles.replaceChildren();
    const companyRoles = Array.isArray(result?.companyRoles) ? result.companyRoles.slice(0, 4) : [];
    for (const role of companyRoles) {
      const id = cleanText(role?.id, 64);
      const title = cleanText(role?.title, 80);
      if (!id || !title) continue;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'catalog-role';
      chip.textContent = title;
      chip.title = [title, cleanText(role.location, 60), kit.agoLabel(role.postedAt)]
        .filter(Boolean)
        .join(' · ');
      chip.addEventListener('click', () =>
        openApp(`/search?job=${encodeURIComponent(id)}`).catch(() => {}),
      );
      roles.append(chip);
    }
    const companyName = cleanText(result?.company?.name, 60) || cleanText(job?.company, 60);
    elements.catalogMoreSummary.textContent =
      summary.companyLine && summary.state !== 'new'
        ? summary.companyLine
        : `More open roles at ${companyName || 'this company'}`;
    elements.catalogMore.hidden = roles.childElementCount === 0;

    const fields = kit.capturedFields(job);
    const capture = elements.catalogCapture;
    capture.hidden = summary.state === 'offline' || fields.length < 3;
    if (!capture.hidden) {
      capture.textContent = `${fields.length} fields ready to save: ${fields.slice(0, 7).join(', ')}${
        fields.length > 7 ? '…' : ''
      }`;
      capture.title = fields.join(', ');
    }
  }

  function renderCatalogAndFit(result, job, { force = false } = {}) {
    const key = JSON.stringify([
      catalogIdentity(job),
      cleanText(job?.description || job?.jd, 12000),
      job?.ats,
      job?.externalId,
    ]);
    if (
      !result ||
      result.disconnected ||
      result.unavailable ||
      result.offline ||
      (!force && jobFitKey === key)
    ) {
      renderCatalog(result, job);
      return;
    }
    const requestId = ++jobFitRequestId;
    jobFitKey = key;
    state.jobFit = null;
    renderCatalog(result, job);
    void send('jobFit', { job, force })
      .then((fit) => {
        if (requestId !== jobFitRequestId) return;
        if (!fit || fit.offline || fit.unavailable) {
          jobFitKey = '';
          return;
        }
        state.jobFit = fit;
        renderCatalog(result, job);
      })
      .catch(() => {
        if (requestId === jobFitRequestId) jobFitKey = '';
      });
  }

  async function loadCatalogMatch(job, { force = false } = {}) {
    if (!elements.catalogMatch) return;
    if (!plausibleJob(job)) {
      hideCatalog();
      return;
    }
    const key = catalogIdentity(job);
    // A link made for another title/company/location (before a correction or a
    // role switch) must not ride along with this save.
    if (state.job?.catalogJobId && state.job.catalogFor !== key) {
      state.job = { ...state.job, catalogJobId: '', catalogFor: '' };
    }
    // Re-renders after a save or stage change keep the answer they already have.
    if (!force && state.catalog && state.catalogKey === key && state.settings.connected) {
      renderCatalogAndFit(state.catalog, job);
      return;
    }
    const requestId = ++catalogRequestId;
    jobFitRequestId += 1;
    jobFitKey = '';
    state.jobFit = null;
    if (!state.settings.connected) {
      state.catalogKey = '';
      renderCatalog({ disconnected: true }, job);
      return;
    }
    elements.catalogMatch.hidden = false;
    elements.catalogMatch.dataset.state = 'checking';
    elements.catalogTitle.textContent = 'Checking our jobs database…';
    renderPostingHealth(job, { checking: true });
    elements.catalogHint.textContent = cleanText(job.company, 80)
      ? `Looking for ${cleanText(job.company, 80)} · ${cleanText(job.title, 80)}`
      : '';
    for (const fieldKey of [
      'catalogOpen',
      'catalogFacts',
      'catalogCandidates',
      'catalogMore',
      'catalogCapture',
    ])
      elements[fieldKey].hidden = true;
    let result;
    try {
      result = await send('catalogMatch', { job, force });
    } catch {
      result = { offline: true };
    }
    if (requestId !== catalogRequestId) return;
    state.catalogKey = result && !result.offline ? key : '';
    renderCatalogAndFit(result, job, { force });
  }

  function renderSavedContacts(items) {
    if (!elements.savedContactsList) return;
    elements.savedContactsList.replaceChildren();
    for (const c of items.slice(0, 5)) {
      const li = document.createElement('li');
      li.className = 'list-row';
      li.textContent = [c.fullName || c.name, c.role, c.companyName || c.company, c.email]
        .filter(Boolean)
        .join(' · ');
      elements.savedContactsList.append(li);
    }
  }

  function renderLearnPrep(plan) {
    if (!elements.learnPrepCard || !plan) return;
    elements.learnRoleTrack.textContent = plan.roleTrack || 'Software Engineering';
    elements.learnSeniorityFocus.textContent = `${plan.seniorityLevel}: ${plan.seniorityFocus}`;

    const fillLinks = (listEl, entries) => {
      if (!listEl) return;
      listEl.replaceChildren();
      // Only Learn pages this user can open: flag-gated and admin-only surfaces drop out.
      const open = (entries || []).filter((entry) => learnUrlAvailable(entry?.url));
      listEl.hidden = open.length === 0;
      const eyebrow = listEl.previousElementSibling;
      if (eyebrow?.classList?.contains?.('eyebrow')) eyebrow.hidden = open.length === 0;
      for (const entry of open) {
        const li = document.createElement('li');
        li.className = 'list-row';
        const copy = document.createElement('div');
        const strong = document.createElement('strong');
        strong.textContent = entry.title;
        const sub = document.createElement('div');
        sub.className = 'subtext';
        sub.textContent = entry.why || entry.tag || '';
        copy.append(strong, sub);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-sm';
        btn.textContent = 'Practice';
        btn.addEventListener('click', () => extensionApi.tabs.create({ url: entry.url }));
        li.append(copy, btn);
        listEl.append(li);
      }
    };

    fillLinks(elements.learnPatternsList, plan.dsaPatterns);
    fillLinks(elements.learnTechList, plan.techModules);
    fillLinks(elements.learnRoomsList, plan.memoryRooms);
  }

  async function loadIntelAndPrep() {
    const job = state.job || {};
    const loadingKey = currentJobKey();
    setIntelLoadedFor(loadingKey);
    const [intelRes, prepRes] = await Promise.all([
      send('getIntel', { job }).catch(() => null),
      send('getLearnPrep', { job }).catch(() => null),
    ]);
    // The side panel moved to another tab's job while this was loading.
    if (currentJobKey() !== loadingKey) return;

    if (intelRes) {
      const bench = intelRes.salaryBenchmark;
      if (bench && (bench.median || bench.p25 || bench.p75)) {
        elements.marketBenchmarkStats.hidden = false;
        const cur = bench.currency || 'USD';
        elements.benchP25.textContent = formatMoney(bench.p25, cur) || '--';
        elements.benchMedian.textContent = formatMoney(bench.median, cur) || '--';
        elements.benchP75.textContent = formatMoney(bench.p75, cur) || '--';
        elements.marketBenchmarkHint.textContent = `Based on ${bench.sampleSize || 1}+ matching roles (${bench.source || 'Linear Job market index'}).`;
        if (elements.paySummary && !compactSalary(job)) {
          elements.paySummary.textContent = `Median ${formatMoney(bench.median, cur) || '--'}`;
        }
      } else {
        elements.marketBenchmarkStats.hidden = true;
        elements.marketBenchmarkHint.textContent = job.title
          ? 'No matching salary cohort samples yet for this exact title.'
          : 'Open a job page to compute P25 / Median / P75 market compensation.';
      }

      const dossier = intelRes.companyIntel || intelRes.company;
      elements.companyDossierFacts.replaceChildren();
      elements.companyPriorList.replaceChildren();
      if (dossier) {
        const openRoles =
          dossier.openRolesCount ??
          dossier.openRoles ??
          dossier.openCount ??
          dossier.openJobs ??
          dossier.activeJobCount ??
          0;
        elements.companyOpenRolesBadge.textContent = `${openRoles} open roles`;
        elements.companyDossierSummary.textContent =
          dossier.description ||
          dossier.summary ||
          `${dossier.name || job.company || 'Employer'} hiring footprint in Linear Job.`;
        if (dossier.name) appendFact('Employer', dossier.name, elements.companyDossierFacts);
        if (dossier.industry) appendFact('Industry', dossier.industry, elements.companyDossierFacts);
        if (typeof dossier.remoteShare === 'number') {
          const pct =
            dossier.remoteShare > 0 && dossier.remoteShare <= 1
              ? Math.round(dossier.remoteShare * 100)
              : Math.round(dossier.remoteShare);
          appendFact('Remote share', `${pct}%`, elements.companyDossierFacts);
        } else if (dossier.remotePolicy) {
          appendFact('Remote policy', dossier.remotePolicy, elements.companyDossierFacts);
        }
        if (Array.isArray(dossier.topRoles) && dossier.topRoles.length) {
          appendFact(
            'Top roles',
            dossier.topRoles.slice(0, 3).join(', '),
            elements.companyDossierFacts,
          );
        }
        if (dossier.domain) appendFact('Domain', dossier.domain, elements.companyDossierFacts);
      }
      const rawPriors = [
        ...(Array.isArray(intelRes.priorApplications) ? intelRes.priorApplications : []),
        ...(Array.isArray(intelRes.localMatches) ? intelRes.localMatches : []),
      ];
      const seenPriorKeys = new Set();
      const priors = [];
      for (const p of rawPriors) {
        const labelTitle = cleanText(p.title || p.jobTitle, 70);
        if (!labelTitle) continue;
        const dedupeKey = `${labelTitle.toLowerCase()}::${String(p.status || '').toLowerCase()}`;
        if (seenPriorKeys.has(dedupeKey)) continue;
        seenPriorKeys.add(dedupeKey);
        priors.push({ labelTitle, status: p.status });
      }
      for (const p of priors.slice(0, 4)) {
        const li = document.createElement('li');
        li.className = 'list-row';
        li.textContent = `${p.labelTitle} · ${statusLabel(p.status, false)}`;
        elements.companyPriorList.append(li);
      }
    }

    if (job.company && state.settings.connected) {
      send('listContacts', { company: job.company })
        .then((res) => renderSavedContacts(res.items || []))
        .catch(() => {});
    }

    if (prepRes?.plan) {
      state.learnPlan = prepRes.plan;
      renderLearnPrep(prepRes.plan);
    }
  }

  function bindInsightsEvents() {
    for (const button of elements.salaryCard?.querySelector?.('.seg-mini')?.children || []) {
      button.addEventListener('click', () => {
        salaryPeriod = button.dataset?.period || 'year';
        renderSalaryPeriod(state.job);
      });
    }

    elements.refreshPostingRating?.addEventListener('click', () => {
      if (state.job) loadCatalogMatch(state.job, { force: true }).catch(() => {});
    });

    elements.clipContactBtn?.addEventListener('click', () =>
      withBusy('Saving contact to Linear Job CRM…', async () => {
        const name = elements.contactNameInput?.value?.trim();
        if (!name) throw new Error('Enter a contact name first.');
        await send('clipContact', {
          name,
          role: elements.contactRoleInput?.value?.trim(),
          company: state.job?.company || '',
          email: elements.contactEmailInput?.value?.trim(),
          linkedinUrl: elements.contactLinkedinInput?.value?.trim(),
          touchChannel: 'extension',
          touchSummary: state.job?.title
            ? `Clipped from ${state.job.title} posting`
            : 'Clipped via Chrome Companion',
        });
        elements.contactNameInput.value = '';
        elements.contactRoleInput.value = '';
        elements.contactEmailInput.value = '';
        elements.contactLinkedinInput.value = '';
        await loadIntelAndPrep();
        return { message: 'Contact saved & touch logged in CRM.', kind: 'ok' };
      }),
    );

    elements.refreshIntelBtn?.addEventListener('click', () => loadIntelAndPrep());

    elements.openLearnMockBtn?.addEventListener('click', () => {
      const url = state.learnPlan?.links?.mockInterview || `${learnOrigin()}/interview`;
      extensionApi.tabs.create({ url });
    });
    elements.openLearnDojoBtn?.addEventListener('click', () => {
      const url = state.learnPlan?.links?.dojo || `${learnOrigin()}/learn/dojo`;
      extensionApi.tabs.create({ url });
    });
    elements.openLearnCompanyBtn?.addEventListener('click', () => {
      const url = state.learnPlan?.links?.companyPrep || `${learnOrigin()}/company-prep`;
      extensionApi.tabs.create({ url });
    });

    elements.fitRing?.addEventListener('click', () => {
      openSection('apply', 'atsPanel');
      if (state.settings.connected) clickIfEnabled(elements.runAtsScoreBtn);
    });
  }

  return {
    plausibleJob,
    catalogIdentity,
    renderInsights,
    nextActionDetails,
    updateNextAction,
    checkDuplicate,
    renderPostStrip,
    hideCatalog,
    renderCatalogAndFit,
    loadCatalogMatch,
    renderCatalog,
    loadIntelAndPrep,
    renderSavedContacts,
    renderLearnPrep,
    renderHeroChips,
    fitScore,
    renderRoleEmptyState,
    renderFitRing,
    renderCompanyResearch,
    bindInsightsEvents,
  };
};
