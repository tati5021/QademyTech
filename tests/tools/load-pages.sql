-- The pages learners open in tests/tools/load.mjs, by course, in the order load-data.sql gave out the courses. Reads only.
select json_object_agg(slug, pages order by slug) from (
  select c.slug, json_agg(substr(l."sourceKey", length(c.slug) + 2) order by s.position, l.position) as pages
  from "Course" c join "Section" s on s."courseId" = c.id join "Lecture" l on l."sectionId" = s.id
  where c.status = 'PUBLISHED' and c."contentPath" is not null and l.type = 'ARTICLE' and l."sourceKey" like c.slug||'/%'
  group by c.slug) x;
