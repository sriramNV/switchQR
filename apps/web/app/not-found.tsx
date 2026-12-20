export default function NotFoundPage() {
  return (
    <main id="main-content" className="page">
      <div className="page__intro">
        <h1 className="page__title">Page not found</h1>
        <p className="page__lead">Check the address or return to the SwitchQR homepage.</p>
      </div>
      <div>
        <a className="button button--primary" href="/">
          Go to the homepage
        </a>
      </div>
    </main>
  );
}
