import { describe, expect, it } from 'vitest';
import type { ApplicationAttachmentRule, ApplicationSectionSchema } from './applicationForm.types';
import { isSearchableSelect, planFormSteps } from './applicationFormLayout';
import { APPLICATION_FORM_SCHEMA } from './applicationSchema';

const section = (id: string, order: number): ApplicationSectionSchema => ({
  id,
  titleAr: id,
  titleEn: id,
  order,
});

const rule = (id: string): ApplicationAttachmentRule => ({
  id,
  labelAr: id,
  labelEn: id,
  acceptedFormats: ['pdf'],
  maxSizeMb: 1,
  maxCount: 1,
  requiredFor: [],
});

const SECTIONS = [
  'personal',
  'education',
  'certifications',
  'experience',
  'training-content',
  'availability',
].map((id, index) => section(id, index + 1));

describe('planFormSteps — the seven-step layout over the schema (P-395)', () => {
  it('joins the certificates to the qualifications step and houses every known upload', () => {
    const plan = planFormSteps(SECTIONS, [rule('photo'), rule('cv'), rule('client-referrals')]);
    expect(plan.steps.map((step) => step.sections.map((s) => s.id))).toEqual([
      ['personal'],
      ['education', 'certifications'],
      ['experience'],
      ['training-content'],
      ['availability'],
    ]);
    expect(plan.stepOfSection.certifications).toBe('section:education');
    expect(plan.stepOfRule).toEqual({
      photo: 'section:personal',
      cv: 'section:experience',
      'client-referrals': 'section:training-content',
    });
    const experience = plan.steps.find((step) => step.id === 'section:experience')!;
    expect(experience.rulesBefore.map((r) => r.id)).toEqual(['cv']);
    expect(plan.unhousedRules).toEqual([]);
  });

  it('keeps a joining section as its own step when its host is not shown', () => {
    const plan = planFormSteps(
      SECTIONS.filter((s) => s.id !== 'education'),
      []
    );
    expect(plan.stepOfSection.certifications).toBe('section:certifications');
  });

  it('leaves an unknown upload, or one whose home is hidden, for an attachments step', () => {
    const plan = planFormSteps(
      SECTIONS.filter((s) => s.id !== 'experience'),
      [rule('cv'), rule('portfolio-scan')]
    );
    expect(plan.unhousedRules.map((r) => r.id)).toEqual(['cv', 'portfolio-scan']);
    expect(plan.stepOfRule).toEqual({});
  });

  it('gives a section the schema adds a step of its own', () => {
    const plan = planFormSteps([...SECTIONS, section('languages', 7)], []);
    expect(plan.steps.at(-1)?.id).toBe('section:languages');
  });
});

describe('isSearchableSelect — BUG-067', () => {
  it('makes every long dropdown of the join form searchable, and only those', () => {
    const searchable = APPLICATION_FORM_SCHEMA.fields
      .filter(isSearchableSelect)
      .map((field) => field.id);
    // The specializations (24), universities (516), certificates (228 + «أخرى»)
    // and the domains master (the four the UAT named: «التخصصات، الشهادات
    // المهنية، الجامعات، وغيرها»).
    expect(searchable).toEqual([
      'domain',
      // BUG-060 — «التخصص العام» is the specialization list since 2026-11-10.
      'generalSpecialization',
      'specializationDetail',
      'universityName',
      'certificateName',
    ]);
    // A short pick list stays a plain one.
    const gender = APPLICATION_FORM_SCHEMA.fields.find((field) => field.id === 'gender')!;
    expect(isSearchableSelect(gender)).toBe(false);
  });
});
