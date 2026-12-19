export default function JsonLd({ data, id = "jsonld" }) {
  if (!data) return null;
  const json = JSON.stringify(data);
  return (
    <script
      id={id}
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}

