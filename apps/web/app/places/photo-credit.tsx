type Credit = { page: string; author: string; license: string; licenseUrl: string };

export function PhotoCredit({ photo, label }: { photo: Credit; label: string }) {
  return (
    <>
      <a href={photo.page} target="_blank" rel="noreferrer">
        {label}
      </a>
      {" · "}
      {photo.author}
      {" · "}
      {photo.licenseUrl ? (
        <a href={photo.licenseUrl} target="_blank" rel="noreferrer">
          {photo.license}
        </a>
      ) : (
        photo.license
      )}
    </>
  );
}
