-- FR-ADM-010: the home page's banners, its featured courses, and landing pages for search engines, edited by staff.
CREATE TABLE "HomeBanner" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "buttonLabel" TEXT NOT NULL,
    "link" TEXT NOT NULL,
    "art" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HomeBanner_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FeaturedCourse" (
    "courseId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "FeaturedCourse_pkey" PRIMARY KEY ("courseId")
);

CREATE TABLE "LandingPage" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "heading" TEXT NOT NULL,
    "seoTitle" TEXT NOT NULL,
    "seoDescription" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "categoryId" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LandingPage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LandingPageCourse" (
    "pageId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "LandingPageCourse_pkey" PRIMARY KEY ("pageId","courseId")
);

CREATE UNIQUE INDEX "LandingPage_slug_key" ON "LandingPage"("slug");

ALTER TABLE "FeaturedCourse" ADD CONSTRAINT "FeaturedCourse_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LandingPage" ADD CONSTRAINT "LandingPage_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LandingPageCourse" ADD CONSTRAINT "LandingPageCourse_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "LandingPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LandingPageCourse" ADD CONSTRAINT "LandingPageCourse_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The banners the home page has had until now.
INSERT INTO "HomeBanner" ("id", "title", "body", "buttonLabel", "link", "art", "position") VALUES
    ('banner-learn', 'Learn skills that move you forward', 'Practical video courses from working professionals. Learn at your pace, on any device, with lifetime access.', 'Explore courses', '/courses', 'learn', 0),
    ('banner-certificate', 'Earn a certificate for every course', 'Finish a course and get a verifiable certificate you can add to your CV and LinkedIn profile.', 'See how it works', '/courses', 'certificate', 1),
    ('banner-teach', 'Teach what you know', 'Turn your expertise into a course. Qademy gives you the tools to record, publish and earn.', 'Become an instructor', '/instructor', 'teach', 2);
