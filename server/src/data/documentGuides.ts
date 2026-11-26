// Module 7: guidance for the nine core application documents (from the original app).
// Writable documents (ai_supported) can get drafting help; official documents are checklist-only.

export interface DocumentGuide {
  doc_type: string;
  title: string;
  category: string;
  ai_supported: boolean;
  summary: string;
  structure: string[];
  checklist: string[];
  mistakes_to_avoid: string[];
}

export const DOCUMENT_GUIDES: DocumentGuide[] = [
  {
    "doc_type": "SOP",
    "title": "Statement of Purpose (SOP)",
    "category": "Writable (AI-Assisted)",
    "ai_supported": true,
    "summary": "A 500–1,000 word essay explaining your academic background, career goals, and why you fit the specific program.",
    "structure": [
      "Introduction: Academic spark and core research/career objective.",
      "Academic Background: Key coursework, CGPA context, and final year project/thesis.",
      "Relevant Experience: Internships, research, or technical projects with measurable outcomes.",
      "Why This University & Program: Specific labs, courses, or faculty aligned with your goals.",
      "Future Goals: Short-term and long-term career plans post-graduation."
    ],
    "checklist": [
      "Kept within the university's word/page limit (usually 1–2 pages)",
      "Tailored specifically to the target university and program",
      "Explained any academic gaps or low grades honestly without excuses",
      "Proofread for grammar, clarity, and academic tone"
    ],
    "mistakes_to_avoid": [
      "Using generic templates without mentioning university-specific labs or courses",
      "Repeating your entire CV line-by-line instead of explaining motivations"
    ]
  },
  {
    "doc_type": "CV",
    "title": "Curriculum Vitae (CV)",
    "category": "Writable (AI-Assisted)",
    "ai_supported": true,
    "summary": "An academic resume highlighting education, research, publications, technical skills, and relevant experience.",
    "structure": [
      "Contact Information (Professional email, LinkedIn, GitHub/Portfolio)",
      "Education (Reverse chronological order with CGPA/percentage)",
      "Research Experience & Final Year Thesis",
      "Publications / Conferences (if any)",
      "Work Experience & Internships",
      "Technical Skills, Certifications & Honors"
    ],
    "checklist": [
      "Formatted cleanly in reverse-chronological order (1–2 pages)",
      "Used strong action verbs and quantified achievements",
      "Excluded unnecessary personal info (e.g., marital status, religion, CNIC)"
    ],
    "mistakes_to_avoid": [
      "Including unverified skills or exaggerated project roles",
      "Using cluttered graphics that fail university ATS parsers"
    ]
  },
  {
    "doc_type": "LOR",
    "title": "Letter of Recommendation (LOR)",
    "category": "Writable (AI-Assisted)",
    "ai_supported": true,
    "summary": "Official endorsement letters (usually 2–3) from professors or supervisors evaluating your academic and research potential.",
    "structure": [
      "Recommender's introduction, title, and relationship to the student",
      "Assessment of student's academic performance (e.g., top 5% of class)",
      "Specific examples of project work, analytical thinking, or teamwork",
      "Strong closing endorsement for graduate study"
    ],
    "checklist": [
      "Requested from professors/supervisors at least 3–4 weeks before deadline",
      "Provided recommenders with your updated CV, transcript, and SOP draft",
      "Confirmed recommenders use official institutional email addresses"
    ],
    "mistakes_to_avoid": [
      "Submitting letters sent from generic @gmail.com/@yahoo.com accounts",
      "Asking someone with a high title who barely knows your actual work"
    ]
  },
  {
    "doc_type": "MOTIVATION_LETTER",
    "title": "Motivation Letter",
    "category": "Writable (AI-Assisted)",
    "ai_supported": true,
    "summary": "Common in European universities (e.g., Germany, Italy, Hungary) and scholarships (DAAD, Stipendium Hungaricum), focusing on personal drive and program fit.",
    "structure": [
      "Formal salutation and clear statement of the program/scholarship applied for",
      "Personal and academic motivation for choosing this discipline",
      "How your background prepares you for the curriculum",
      "Why this specific country and university ecosystem"
    ],
    "checklist": [
      "Addressed specific scholarship or university motivation prompts",
      "Formatted as a formal letter (1 page max unless stated otherwise)",
      "Connected personal goals to societal/industry impact"
    ],
    "mistakes_to_avoid": [
      "Confusing a Motivation Letter with a purely technical Research Proposal"
    ]
  },
  {
    "doc_type": "RESEARCH_PROPOSAL",
    "title": "Research Proposal",
    "category": "Writable (AI-Assisted)",
    "ai_supported": true,
    "summary": "Required for PhD and research-based Master's programs to demonstrate your ability to formulate a rigorous scientific inquiry.",
    "structure": [
      "Working Title & Abstract",
      "Problem Statement & Research Gap (backed by recent literature)",
      "Research Objectives / Questions",
      "Proposed Methodology & Tools/Datasets",
      "Expected Contributions & Tentative Timeline",
      "References (IEEE/APA format)"
    ],
    "checklist": [
      "Aligned topic with a potential supervisor's active research area",
      "Included recent peer-reviewed citations",
      "Verified feasibility within the program's duration"
    ],
    "mistakes_to_avoid": [
      "Proposing an overly broad topic without concrete methodology",
      "Copying text without proper citation (plagiarism check failure)"
    ]
  },
  {
    "doc_type": "ACADEMIC_TRANSCRIPTS",
    "title": "Academic Transcripts",
    "category": "Official Document (Checklist & Verification)",
    "ai_supported": false,
    "summary": "Official semester-by-semester record of courses taken and grades/marks earned from your university or board.",
    "structure": [
      "Complete semester-wise mark sheets / transcript",
      "Official grading scale legend (usually printed on the back of transcript)",
      "Official seal and signature of the Controller of Examinations"
    ],
    "checklist": [
      "Obtained official sealed transcript from university examination department",
      "Verified HEC attestation (for Pakistani university degrees, if required by destination)",
      "Scanned both front and back (grading scale) in high-resolution color PDF"
    ],
    "mistakes_to_avoid": [
      "Uploading unverified student portal screenshots instead of official transcripts",
      "Omitting the back page showing the CGPA-to-percentage conversion scale"
    ]
  },
  {
    "doc_type": "DEGREE_CERTIFICATES",
    "title": "Degree Certificates",
    "category": "Official Document (Checklist & Verification)",
    "ai_supported": false,
    "summary": "Formal diploma or provisional certificate proving completion of your Bachelor's, Master's, or Intermediate/HSSC qualification.",
    "structure": [
      "Original Degree Certificate (or Provisional Certificate if recently graduated)",
      "Official English translation (if original is not in English)",
      "Required attestations (HEC / IBCC / MOFA / Apostille depending on country)"
    ],
    "checklist": [
      "Checked whether university accepts Provisional Certificate while awaiting final degree",
      "Completed HEC (higher ed) or IBCC (Matric/Inter) attestation where required",
      "Verified country-specific legalization rules (e.g., Apostille for Hague countries)"
    ],
    "mistakes_to_avoid": [
      "Waiting until the last week for HEC/MOFA attestation appointments"
    ]
  },
  {
    "doc_type": "PASSPORT",
    "title": "Passport",
    "category": "Official Document (Checklist & Verification)",
    "ai_supported": false,
    "summary": "Valid international travel document required for university registration, English tests (IELTS/TOEFL), and student visa filing.",
    "structure": [
      "Biographical data page (photo, passport number, issue/expiry dates)",
      "Signature page (if applicable)"
    ],
    "checklist": [
      "Verified passport is valid for at least 12–18 months beyond intended travel date",
      "Confirmed full name spelling matches academic transcripts and degrees exactly",
      "Ensured at least 2–4 blank pages remain for visa stickers"
    ],
    "mistakes_to_avoid": [
      "Applying with an expired passport or mismatched name spelling across documents"
    ]
  },
  {
    "doc_type": "ENGLISH_PROFICIENCY",
    "title": "English Proficiency Certificates",
    "category": "Official Document (Checklist & Verification)",
    "ai_supported": false,
    "summary": "Proof of English ability via IELTS, TOEFL iBT, PTE Academic, Duolingo English Test, or an official Medium of Instruction (MOI) letter.",
    "structure": [
      "Official Test Report Form (TRF) showing overall and band/section scores",
      "OR Official Medium of Instruction (MOI) certificate on university letterhead (where accepted)"
    ],
    "checklist": [
      "Verified minimum overall AND individual band scores for target program",
      "Confirmed test score validity (IELTS/TOEFL are valid for 2 years)",
      "Checked if university explicitly accepts MOI letter instead of IELTS/TOEFL"
    ],
    "mistakes_to_avoid": [
      "Assuming all universities in Germany/Europe waive IELTS with an MOI letter without checking program pages"
    ]
  }
];

export const DOC_TYPES = DOCUMENT_GUIDES.map((g) => g.doc_type);
export const findGuide = (docType: string) => DOCUMENT_GUIDES.find((g) => g.doc_type === docType);
