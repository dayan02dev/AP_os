// ApplicationTab — schema-driven render of every wizard answer, grouped by
// the section blocks defined in applicationSchemas.js. Conditional sections
// (e.g. RDI Scheme) render only for applications they apply to.

import SectionBlock from "./SectionBlock.jsx";
import { visibleSections } from "../applicationSchemas.js";

export default function ApplicationTab({ schema, application, applicationId, signedUrl }) {
  if (!Array.isArray(schema) || schema.length === 0) {
    return (
      <div className="inline-error" role="alert">
        Schema for this track isn't available yet — can't render the application.
      </div>
    );
  }
  const sections = visibleSections(schema, application);
  return (
    <>
      {sections.map((section) => (
        <SectionBlock
          key={section.section_title}
          section={section}
          totalSections={sections.length}
          application={application}
          applicationId={applicationId}
          signedUrl={signedUrl}
        />
      ))}
    </>
  );
}
