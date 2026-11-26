-- CreateTable
CREATE TABLE "countries" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "code" VARCHAR(10) NOT NULL,
    "flag_emoji" VARCHAR(10),
    "tagline" VARCHAR(255),
    "overview" TEXT,
    "education_system" TEXT,
    "degree_programs" JSONB,
    "tuition_summary" VARCHAR(255),
    "tuition_min_usd" INTEGER,
    "tuition_max_usd" INTEGER,
    "tuition_notes" TEXT,
    "living_cost_summary" VARCHAR(255),
    "living_cost_monthly_min_usd" INTEGER,
    "living_cost_monthly_max_usd" INTEGER,
    "language_requirements" TEXT,
    "english_requirements" TEXT,
    "part_time_work" TEXT,
    "post_study_work" TEXT,
    "visa_summary" TEXT,
    "scholarship_summary" TEXT,
    "scholarship_highlights" JSONB,
    "official_source_url" VARCHAR(255),
    "visa_portal_url" VARCHAR(255),
    "last_verified_at" DATE,
    "next_review_date" DATE,
    "verification_status" VARCHAR(60) NOT NULL DEFAULT 'Needs rechecking',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "display_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "countries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "country_intakes" (
    "id" SERIAL NOT NULL,
    "country_id" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "study_start" VARCHAR(100),
    "application_window" VARCHAR(200),
    "applies_to" VARCHAR(100),
    "notes" TEXT,
    "display_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "country_intakes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "universities" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "country" VARCHAR(100) NOT NULL,
    "city" VARCHAR(100),
    "official_website" VARCHAR(255),
    "logo_url" VARCHAR(255),

    CONSTRAINT "universities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scholarships" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "country" VARCHAR(100) NOT NULL,
    "university_name" VARCHAR(255),
    "funding_organization" VARCHAR(255) NOT NULL,
    "degree_level" VARCHAR(50) NOT NULL,
    "scholarship_category" VARCHAR(50) NOT NULL,
    "financial_coverage_summary" TEXT NOT NULL,
    "monthly_stipend" VARCHAR(120),
    "tuition_fee_coverage" VARCHAR(120),
    "accommodation_support" VARCHAR(120),
    "travel_allowance" VARCHAR(120),
    "opening_date" DATE NOT NULL,
    "closing_date" DATE NOT NULL,
    "required_documents" JSONB NOT NULL DEFAULT '[]',
    "application_procedure" TEXT NOT NULL,
    "official_application_url" TEXT NOT NULL,
    "verification_status" VARCHAR(60) NOT NULL DEFAULT 'Needs rechecking',
    "last_verified_at" DATE,
    "next_review_date" DATE,
    "is_sponsored" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scholarships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scholarship_eligibility" (
    "id" SERIAL NOT NULL,
    "scholarship_id" INTEGER NOT NULL,
    "eligible_nationalities" JSONB NOT NULL DEFAULT '[]',
    "min_cgpa" DOUBLE PRECISION,
    "cgpa_note" VARCHAR(255),
    "eligible_fields" JSONB NOT NULL DEFAULT '[]',
    "english_requirement_type" VARCHAR(100),
    "min_ielts_score" DOUBLE PRECISION,
    "min_toefl_score" INTEGER,
    "requires_professor_acceptance" BOOLEAN NOT NULL DEFAULT false,
    "additional_notes" TEXT,

    CONSTRAINT "scholarship_eligibility_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_scholarships" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "scholarship_id" INTEGER NOT NULL,
    "saved_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_scholarships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "professors" (
    "id" SERIAL NOT NULL,
    "university_id" INTEGER NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "designation" VARCHAR(150) NOT NULL,
    "department" VARCHAR(150) NOT NULL,
    "public_email" VARCHAR(150),
    "faculty_profile_url" VARCHAR(255),
    "lab_name" VARCHAR(200),
    "lab_website" VARCHAR(255),
    "bio" TEXT,
    "supervision_status" VARCHAR(100) NOT NULL DEFAULT 'Unknown: check the faculty page',
    "verification_status" VARCHAR(60) NOT NULL DEFAULT 'Needs rechecking',
    "last_verified_at" DATE,
    "next_review_date" DATE,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "professors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_areas" (
    "id" SERIAL NOT NULL,
    "professor_id" INTEGER NOT NULL,
    "field_name" VARCHAR(150) NOT NULL,
    "keywords" VARCHAR(255),

    CONSTRAINT "research_areas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "professor_publications" (
    "id" SERIAL NOT NULL,
    "professor_id" INTEGER NOT NULL,
    "title" VARCHAR(300) NOT NULL,
    "year" INTEGER NOT NULL,
    "venue" VARCHAR(200),
    "link" VARCHAR(255),

    CONSTRAINT "professor_publications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "application_guides" (
    "id" SERIAL NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "country_id" INTEGER,
    "summary" TEXT,
    "estimated_timeline" VARCHAR(200),
    "official_source_url" VARCHAR(255),
    "verification_status" VARCHAR(60) NOT NULL DEFAULT 'Needs rechecking',
    "last_verified_at" DATE,
    "next_review_date" DATE,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "display_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "application_guides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guide_steps" (
    "id" SERIAL NOT NULL,
    "guide_id" INTEGER NOT NULL,
    "step_number" INTEGER NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "summary" TEXT NOT NULL,
    "details" TEXT,
    "estimated_time" VARCHAR(100),
    "is_optional" BOOLEAN NOT NULL DEFAULT false,
    "official_links" JSONB,
    "linked_path" VARCHAR(100),
    "linked_label" VARCHAR(100),

    CONSTRAINT "guide_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "required_documents" (
    "id" SERIAL NOT NULL,
    "step_id" INTEGER NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "is_mandatory" BOOLEAN NOT NULL DEFAULT true,
    "display_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "required_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guide_progress" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "step_id" INTEGER NOT NULL,
    "completed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guide_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_applications" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "university_id" INTEGER,
    "custom_university_name" VARCHAR(255),
    "program_name" VARCHAR(255) NOT NULL,
    "degree_level" VARCHAR(50) NOT NULL DEFAULT 'Master''s',
    "application_deadline" DATE,
    "scholarship_deadline" DATE,
    "submission_date" DATE,
    "status" VARCHAR(50) NOT NULL DEFAULT 'Planning',
    "interview_status" VARCHAR(50) NOT NULL DEFAULT 'Not scheduled',
    "admission_decision" VARCHAR(50) NOT NULL DEFAULT 'Pending',
    "portal_url" VARCHAR(500),
    "application_fee_paid" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "checklist" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visa_guides" (
    "id" SERIAL NOT NULL,
    "country" VARCHAR(100) NOT NULL,
    "country_code" VARCHAR(10) NOT NULL,
    "flag_emoji" VARCHAR(10),
    "visa_title" VARCHAR(200) NOT NULL,
    "financial_type" VARCHAR(150) NOT NULL,
    "financial_amount_formatted" VARCHAR(100) NOT NULL,
    "financial_amount_num" DOUBLE PRECISION NOT NULL,
    "currency" VARCHAR(10) NOT NULL DEFAULT 'EUR',
    "financial_details" TEXT NOT NULL,
    "approved_providers" VARCHAR(255),
    "processing_time" VARCHAR(100) NOT NULL,
    "embassy_name" VARCHAR(200) NOT NULL,
    "embassy_portal_url" VARCHAR(255) NOT NULL,
    "appointment_system" VARCHAR(255),
    "part_time_work" VARCHAR(255) NOT NULL,
    "post_study_work" VARCHAR(255) NOT NULL,
    "health_insurance" TEXT NOT NULL,
    "arrival_procedures" TEXT NOT NULL,
    "official_source_url" VARCHAR(255) NOT NULL,
    "verification_status" VARCHAR(60) NOT NULL DEFAULT 'Needs rechecking',
    "last_verified_at" DATE,
    "next_review_date" DATE,

    CONSTRAINT "visa_guides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visa_checklist_items" (
    "id" SERIAL NOT NULL,
    "visa_guide_id" INTEGER NOT NULL,
    "stage" VARCHAR(50) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "is_mandatory" BOOLEAN NOT NULL DEFAULT true,
    "official_form_url" VARCHAR(255),
    "display_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "visa_checklist_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visa_checklist_progress" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "item_id" INTEGER NOT NULL,
    "completed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "visa_checklist_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_posts" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "body" TEXT NOT NULL,
    "category" VARCHAR(60) NOT NULL,
    "country" VARCHAR(100),
    "university_id" INTEGER,
    "status" VARCHAR(20) NOT NULL DEFAULT 'approved',
    "moderation_note" TEXT,
    "risk_flags" JSONB,
    "reviewed_by_id" INTEGER,
    "reviewed_at" TIMESTAMP(3),
    "helpful_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "community_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_replies" (
    "id" SERIAL NOT NULL,
    "post_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'approved',
    "moderation_note" TEXT,
    "risk_flags" JSONB,
    "reviewed_by_id" INTEGER,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "community_replies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_reports" (
    "id" SERIAL NOT NULL,
    "reporter_id" INTEGER NOT NULL,
    "target_type" VARCHAR(10) NOT NULL,
    "target_id" INTEGER NOT NULL,
    "reason" VARCHAR(30) NOT NULL,
    "details" TEXT,
    "status" VARCHAR(15) NOT NULL DEFAULT 'open',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "community_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_post_helpful" (
    "id" SERIAL NOT NULL,
    "post_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "community_post_helpful_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_documents" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "doc_type" VARCHAR(50) NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'Not started',
    "checklist_done" JSONB NOT NULL DEFAULT '[]',
    "notes" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_drafts" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "doc_type" VARCHAR(50) NOT NULL,
    "action" VARCHAR(20) NOT NULL,
    "target_university" VARCHAR(255),
    "target_program" VARCHAR(255),
    "user_facts" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "source" VARCHAR(20) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "countries_name_key" ON "countries"("name");

-- CreateIndex
CREATE UNIQUE INDEX "countries_slug_key" ON "countries"("slug");

-- CreateIndex
CREATE INDEX "country_intakes_country_id_idx" ON "country_intakes"("country_id");

-- CreateIndex
CREATE INDEX "universities_name_idx" ON "universities"("name");

-- CreateIndex
CREATE INDEX "universities_country_idx" ON "universities"("country");

-- CreateIndex
CREATE UNIQUE INDEX "universities_name_country_key" ON "universities"("name", "country");

-- CreateIndex
CREATE INDEX "scholarships_country_idx" ON "scholarships"("country");

-- CreateIndex
CREATE INDEX "scholarships_closing_date_idx" ON "scholarships"("closing_date");

-- CreateIndex
CREATE UNIQUE INDEX "scholarships_name_country_key" ON "scholarships"("name", "country");

-- CreateIndex
CREATE UNIQUE INDEX "scholarship_eligibility_scholarship_id_key" ON "scholarship_eligibility"("scholarship_id");

-- CreateIndex
CREATE INDEX "saved_scholarships_user_id_idx" ON "saved_scholarships"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "saved_scholarships_user_id_scholarship_id_key" ON "saved_scholarships"("user_id", "scholarship_id");

-- CreateIndex
CREATE INDEX "professors_university_id_idx" ON "professors"("university_id");

-- CreateIndex
CREATE INDEX "professors_name_idx" ON "professors"("name");

-- CreateIndex
CREATE UNIQUE INDEX "professors_name_university_id_key" ON "professors"("name", "university_id");

-- CreateIndex
CREATE INDEX "research_areas_professor_id_idx" ON "research_areas"("professor_id");

-- CreateIndex
CREATE INDEX "research_areas_field_name_idx" ON "research_areas"("field_name");

-- CreateIndex
CREATE INDEX "professor_publications_professor_id_idx" ON "professor_publications"("professor_id");

-- CreateIndex
CREATE UNIQUE INDEX "application_guides_slug_key" ON "application_guides"("slug");

-- CreateIndex
CREATE INDEX "application_guides_country_id_idx" ON "application_guides"("country_id");

-- CreateIndex
CREATE UNIQUE INDEX "guide_steps_guide_id_step_number_key" ON "guide_steps"("guide_id", "step_number");

-- CreateIndex
CREATE INDEX "required_documents_step_id_idx" ON "required_documents"("step_id");

-- CreateIndex
CREATE UNIQUE INDEX "guide_progress_user_id_step_id_key" ON "guide_progress"("user_id", "step_id");

-- CreateIndex
CREATE INDEX "student_applications_user_id_idx" ON "student_applications"("user_id");

-- CreateIndex
CREATE INDEX "student_applications_user_id_status_idx" ON "student_applications"("user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "visa_guides_country_key" ON "visa_guides"("country");

-- CreateIndex
CREATE INDEX "visa_checklist_items_visa_guide_id_idx" ON "visa_checklist_items"("visa_guide_id");

-- CreateIndex
CREATE UNIQUE INDEX "visa_checklist_items_visa_guide_id_title_key" ON "visa_checklist_items"("visa_guide_id", "title");

-- CreateIndex
CREATE UNIQUE INDEX "visa_checklist_progress_user_id_item_id_key" ON "visa_checklist_progress"("user_id", "item_id");

-- CreateIndex
CREATE INDEX "community_posts_status_created_at_idx" ON "community_posts"("status", "created_at");

-- CreateIndex
CREATE INDEX "community_posts_category_idx" ON "community_posts"("category");

-- CreateIndex
CREATE INDEX "community_posts_country_idx" ON "community_posts"("country");

-- CreateIndex
CREATE INDEX "community_posts_user_id_idx" ON "community_posts"("user_id");

-- CreateIndex
CREATE INDEX "community_replies_post_id_idx" ON "community_replies"("post_id");

-- CreateIndex
CREATE INDEX "community_replies_status_idx" ON "community_replies"("status");

-- CreateIndex
CREATE INDEX "community_replies_user_id_idx" ON "community_replies"("user_id");

-- CreateIndex
CREATE INDEX "community_reports_target_type_target_id_status_idx" ON "community_reports"("target_type", "target_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "community_reports_reporter_id_target_type_target_id_key" ON "community_reports"("reporter_id", "target_type", "target_id");

-- CreateIndex
CREATE UNIQUE INDEX "community_post_helpful_post_id_user_id_key" ON "community_post_helpful"("post_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_documents_user_id_doc_type_key" ON "student_documents"("user_id", "doc_type");

-- CreateIndex
CREATE INDEX "document_drafts_user_id_doc_type_created_at_idx" ON "document_drafts"("user_id", "doc_type", "created_at");

-- AddForeignKey
ALTER TABLE "country_intakes" ADD CONSTRAINT "country_intakes_country_id_fkey" FOREIGN KEY ("country_id") REFERENCES "countries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scholarship_eligibility" ADD CONSTRAINT "scholarship_eligibility_scholarship_id_fkey" FOREIGN KEY ("scholarship_id") REFERENCES "scholarships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_scholarships" ADD CONSTRAINT "saved_scholarships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_scholarships" ADD CONSTRAINT "saved_scholarships_scholarship_id_fkey" FOREIGN KEY ("scholarship_id") REFERENCES "scholarships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "professors" ADD CONSTRAINT "professors_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_areas" ADD CONSTRAINT "research_areas_professor_id_fkey" FOREIGN KEY ("professor_id") REFERENCES "professors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "professor_publications" ADD CONSTRAINT "professor_publications_professor_id_fkey" FOREIGN KEY ("professor_id") REFERENCES "professors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_guides" ADD CONSTRAINT "application_guides_country_id_fkey" FOREIGN KEY ("country_id") REFERENCES "countries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guide_steps" ADD CONSTRAINT "guide_steps_guide_id_fkey" FOREIGN KEY ("guide_id") REFERENCES "application_guides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "required_documents" ADD CONSTRAINT "required_documents_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "guide_steps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guide_progress" ADD CONSTRAINT "guide_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guide_progress" ADD CONSTRAINT "guide_progress_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "guide_steps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_applications" ADD CONSTRAINT "student_applications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_applications" ADD CONSTRAINT "student_applications_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visa_checklist_items" ADD CONSTRAINT "visa_checklist_items_visa_guide_id_fkey" FOREIGN KEY ("visa_guide_id") REFERENCES "visa_guides"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visa_checklist_progress" ADD CONSTRAINT "visa_checklist_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visa_checklist_progress" ADD CONSTRAINT "visa_checklist_progress_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "visa_checklist_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_posts" ADD CONSTRAINT "community_posts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_posts" ADD CONSTRAINT "community_posts_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_posts" ADD CONSTRAINT "community_posts_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_replies" ADD CONSTRAINT "community_replies_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "community_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_replies" ADD CONSTRAINT "community_replies_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_replies" ADD CONSTRAINT "community_replies_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_reports" ADD CONSTRAINT "community_reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_post_helpful" ADD CONSTRAINT "community_post_helpful_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "community_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_post_helpful" ADD CONSTRAINT "community_post_helpful_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_documents" ADD CONSTRAINT "student_documents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_drafts" ADD CONSTRAINT "document_drafts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
