export default function Head() {
  return (
    <>
      <title>SikaSchool - Cours particuliers et soutien scolaire</title>
      <meta content="width=device-width, initial-scale=1" name="viewport" />
      <meta
        name="description"
        content="SikaSchool propose des cours particuliers et du soutien scolaire pour tous les niveaux. Comprendre, Progresser, Réussir avec nos professeurs qualifiés."
      />
      <meta
        name="keywords"
        content="cours particuliers, soutien scolaire, professeurs, éducation, SikaSchool"
      />
      <meta name="author" content="SikaSchool" />

      {/* Favicon */}
      <link rel="icon" href="/favicon.ico" />
      <link
        rel="icon"
        type="image/png"
        sizes="16x16"
        href="/favicon-16x16.png"
      />
      <link
        rel="icon"
        type="image/png"
        sizes="32x32"
        href="/favicon-32x32.png"
      />
      <link rel="apple-touch-icon" href="/apple-touch-icon.png" />

      {/* Open Graph */}
      <meta
        property="og:title"
        content="SikaSchool - Cours particuliers et soutien scolaire"
      />
      <meta
        property="og:description"
        content="SikaSchool propose des cours particuliers et du soutien scolaire pour tous les niveaux. Comprendre, Progresser, Réussir avec nos professeurs qualifiés."
      />
      <meta property="og:type" content="website" />
      <meta property="og:url" content="https://www.sikaschool.com" />
      <meta property="og:image" content="/images/logo/sika-light.svg" />

      {/* Twitter Card */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta
        name="twitter:title"
        content="SikaSchool - Cours particuliers et soutien scolaire"
      />
      <meta
        name="twitter:description"
        content="SikaSchool propose des cours particuliers et du soutien scolaire pour tous les niveaux. Comprendre, Progresser, Réussir avec nos professeurs qualifiés."
      />
      <meta name="twitter:image" content="/images/logo/sika-light.svg" />
    </>
  );
}
