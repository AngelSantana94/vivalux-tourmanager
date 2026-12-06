// Política de Cookies — conforme al art. 22.2 de la LSSI-CE, al RGPD,
// a la Directiva 2002/58/CE (ePrivacy) y a la Guía sobre el uso de las
// cookies de la AEPD.
// Rellena los datos entre corchetes en el objeto COMPANY y ajusta la
// tabla de cookies a las que use realmente tu aplicación.

const COMPANY = {
  name: "[NOMBRE O RAZÓN SOCIAL]",
  taxId: "[NIF/CIF]",
  address: "[DIRECCIÓN POSTAL COMPLETA]",
  email: "[EMAIL DE CONTACTO]",
  website: "[https://TU-DOMINIO.com]",
  lastUpdate: "[DD/MM/AAAA]",
};

type CookieRow = {
  name: string;
  provider: string;
  purpose: string;
  duration: string;
  type: string;
};

// Cookies técnicas (exentas de consentimiento, art. 22.2 LSSI-CE).
// Ajusta nombres y duraciones a las reales de tu proyecto.
const TECHNICAL_COOKIES: CookieRow[] = [
  {
    name: "[sb-…-auth-token]",
    provider: "Propia / proveedor de autenticación",
    purpose: "Mantener la sesión iniciada del usuario y su autenticación.",
    duration: "[Sesión / hasta 1 año si marca «Recordarme»]",
    type: "Técnica (necesaria)",
  },
  {
    name: "[i18nextLng]",
    provider: "Propia",
    purpose: "Recordar el idioma elegido por el usuario.",
    duration: "[Persistente, p. ej. 1 año]",
    type: "Técnica (personalización)",
  },
];

// Cookies analíticas / publicitarias (requieren consentimiento previo).
// Déjalo vacío si no usas ninguna.
const OPTIONAL_COOKIES: CookieRow[] = [
  // {
  //   name: "_ga",
  //   provider: "Google LLC",
  //   purpose: "Distinguir usuarios para estadísticas de uso.",
  //   duration: "2 años",
  //   type: "Analítica",
  // },
];

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-6">
      <h2 className="font-serif text-lg text-gray-900 font-semibold mb-2">
        {title}
      </h2>
      <div className="text-sm text-gray-700 leading-relaxed space-y-2">
        {children}
      </div>
    </section>
  );
}

function CookieTable({ rows }: { rows: CookieRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs border border-gray-200">
        <thead className="bg-gray-50 text-left">
          <tr>
            <th className="p-2 border-b">Nombre</th>
            <th className="p-2 border-b">Titular</th>
            <th className="p-2 border-b">Finalidad</th>
            <th className="p-2 border-b">Duración</th>
            <th className="p-2 border-b">Tipo</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.name}>
              <td className="p-2 border-b align-top font-mono">{c.name}</td>
              <td className="p-2 border-b align-top">{c.provider}</td>
              <td className="p-2 border-b align-top">{c.purpose}</td>
              <td className="p-2 border-b align-top">{c.duration}</td>
              <td className="p-2 border-b align-top">{c.type}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function CookiesPolicy() {
  return (
    <article className="max-w-3xl mx-auto px-5 py-8 text-gray-800">
      <h1 className="font-serif text-2xl text-gray-900 font-semibold mb-1">
        Política de Cookies
      </h1>
      <p className="text-xs text-gray-500 mb-6">
        Última actualización: {COMPANY.lastUpdate}
      </p>

      <Section title="1. Responsable">
        <p>
          El titular de este sitio web es <strong>VILVALUX.TOURS</strong>{" "}
          (NIF/CIF {COMPANY.taxId}), con domicilio en BRUGGE, BELGIUM. Contacto:
          info@vivalux.tours. Sitio web: vivalux.tours.
        </p>
      </Section>

      <Section title="2. ¿Qué son las cookies?">
        <p>
          Las cookies son pequeños archivos que un sitio web almacena en tu
          dispositivo (ordenador, tablet o móvil) cuando lo visitas. Permiten,
          entre otras cosas, recordar tus preferencias, mantener tu sesión o
          analizar cómo se usa el sitio. Esta política también abarca
          tecnologías similares, como el almacenamiento local (
          <em>localStorage</em>) del navegador.
        </p>
      </Section>

      <Section title="3. Tipos de cookies según su finalidad">
        <ul className="list-disc pl-5">
          <li>
            <strong>Técnicas o necesarias:</strong> imprescindibles para el
            funcionamiento del sitio y para prestar el servicio solicitado
            (inicio de sesión, seguridad, idioma). Están exentas de
            consentimiento (art. 22.2 LSSI-CE).
          </li>
          <li>
            <strong>De preferencias o personalización:</strong> recuerdan
            opciones como el idioma.
          </li>
          <li>
            <strong>Analíticas:</strong> permiten medir y analizar el uso del
            sitio. Solo se instalan con tu consentimiento.
          </li>
          <li>
            <strong>Publicitarias o de comportamiento:</strong> gestionan
            espacios publicitarios o crean perfiles. Solo se instalan con tu
            consentimiento.
          </li>
        </ul>
        <p>
          Según su titular, pueden ser <strong>propias</strong> (gestionadas por
          nosotros) o <strong>de terceros</strong>; y según su duración, de{" "}
          <strong>sesión</strong> (se eliminan al cerrar el navegador) o{" "}
          <strong>persistentes</strong>.
        </p>
      </Section>

      <Section title="4. Cookies que utilizamos">
        <h3 className="font-semibold text-gray-900 text-sm">
          4.1. Cookies técnicas (sin consentimiento)
        </h3>
        <CookieTable rows={TECHNICAL_COOKIES} />

        <h3 className="font-semibold text-gray-900 text-sm pt-3">
          4.2. Cookies analíticas y publicitarias (con consentimiento)
        </h3>
        {OPTIONAL_COOKIES.length > 0 ? (
          <CookieTable rows={OPTIONAL_COOKIES} />
        ) : (
          <p>
            Actualmente no utilizamos cookies analíticas, publicitarias ni de
            comportamiento. Si en el futuro las incorporamos, actualizaremos
            esta política y te solicitaremos tu consentimiento previo.
          </p>
        )}
      </Section>

      <Section title="5. Inicio de sesión con Google">
        <p>
          Si eliges acceder con Google, Google Ireland Limited puede instalar
          sus propias cookies durante el proceso de autenticación, bajo su
          responsabilidad. Consulta la política de privacidad y de cookies de
          Google en{" "}
          <a
            href="https://policies.google.com/technologies/cookies"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--primary)] underline"
          >
            policies.google.com
          </a>
          .
        </p>
      </Section>

      <Section title="6. Cómo gestionar o desactivar las cookies">
        <p>
          Puedes aceptar, rechazar o eliminar las cookies desde la configuración
          de tu navegador. Ten en cuenta que, si bloqueas las cookies técnicas,
          algunas funciones (como mantener la sesión) pueden dejar de funcionar.
          Guías de los principales navegadores:
        </p>
        <ul className="list-disc pl-5">
          <li>
            <a
              href="https://support.google.com/chrome/answer/95647"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--primary)] underline"
            >
              Google Chrome
            </a>
          </li>
          <li>
            <a
              href="https://support.mozilla.org/es/kb/habilitar-y-deshabilitar-cookies-sitios-web-rastrear-preferencias"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--primary)] underline"
            >
              Mozilla Firefox
            </a>
          </li>
          <li>
            <a
              href="https://support.apple.com/es-es/guide/safari/sfri11471/mac"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--primary)] underline"
            >
              Safari
            </a>
          </li>
          <li>
            <a
              href="https://support.microsoft.com/es-es/microsoft-edge/eliminar-las-cookies-en-microsoft-edge-63947406-40ac-c3b8-57b9-2a946a29ae09"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--primary)] underline"
            >
              Microsoft Edge
            </a>
          </li>
        </ul>
        <p>
          Podrás retirar o modificar tu consentimiento en cualquier momento
          [INDICA AQUÍ DÓNDE: panel de configuración de cookies, enlace en el
          pie de página, etc.].
        </p>
      </Section>

      <Section title="7. Más información y tus derechos">
        <p>
          El tratamiento de datos personales derivado del uso de cookies se rige
          por nuestra Política de Privacidad. Puedes ejercer tus derechos
          escribiendo a info@vivalux.tours y, si lo estimas necesario, reclamar
          ante la Agencia Española de Protección de Datos (
          <a
            href="https://www.aepd.es"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--primary)] underline"
          >
            www.aepd.es
          </a>
          ).
        </p>
      </Section>

      <Section title="8. Actualizaciones">
        <p>
          Podemos modificar esta política para reflejar cambios en las cookies
          utilizadas o en la normativa. Te recomendamos revisarla
          periódicamente.
        </p>
      </Section>
    </article>
  );
}
