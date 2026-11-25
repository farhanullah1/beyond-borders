-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "full_name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_profiles" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "nationality" VARCHAR(100) NOT NULL DEFAULT 'Pakistan',
    "current_country" VARCHAR(100),
    "current_degree" VARCHAR(100),
    "previous_qualification" VARCHAR(150),
    "score_type" VARCHAR(30) NOT NULL DEFAULT 'cgpa',
    "score_scale" DOUBLE PRECISION NOT NULL DEFAULT 4.0,
    "score_value" DOUBLE PRECISION,
    "field_of_study" VARCHAR(150),
    "graduation_year" INTEGER,
    "english_test" VARCHAR(50) NOT NULL DEFAULT 'None',
    "english_score" DOUBLE PRECISION,
    "preferred_destination" VARCHAR(100),
    "budget_amount" DOUBLE PRECISION,
    "budget_currency" VARCHAR(10) NOT NULL DEFAULT 'USD',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session" (
    "sid" VARCHAR NOT NULL,
    "sess" JSON NOT NULL,
    "expire" TIMESTAMP(6) NOT NULL,

    CONSTRAINT "session_pkey" PRIMARY KEY ("sid")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "student_profiles_user_id_key" ON "student_profiles"("user_id");

-- CreateIndex
CREATE INDEX "IDX_session_expire" ON "session"("expire");

-- AddForeignKey
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
