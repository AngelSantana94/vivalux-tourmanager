// Términos y Condiciones de Uso / Aviso Legal — conforme a la LSSI-CE
// (art. 10), al Real Decreto Legislativo 1/2007 (Ley General para la
// Defensa de los Consumidores y Usuarios) y al Reglamento (UE) 524/2013
// sobre resolución de litigios en línea.
// Rellena los datos entre corchetes en el objeto COMPANY.

const COMPANY = {
  name: "[NOMBRE O RAZÓN SOCIAL]",
  taxId: "[NIF/CIF]",
  address: "[DIRECCIÓN POSTAL COMPLETA]",
  email: "[EMAIL DE CONTACTO]",
  phone: "[TELÉFONO (opcional)]",
  registry:
    "[Inscrita en el Registro Mercantil de ___, Tomo ___, Folio ___, Hoja ___]",
  website: "[https://TU-DOMINIO.com]",
  jurisdiction: "[CIUDAD DE LOS JUZGADOS Y TRIBUNALES, p. ej. Madrid]",
  lastUpdate: "[DD/MM/AAAA]",
};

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

export default function TermsOfService() {
  return (
    <article className="max-w-3xl mx-auto px-5 py-8 text-gray-800">
      <h1 className="font-serif text-2xl text-gray-900 font-semibold mb-1">
        Términos y Condiciones de Uso
      </h1>
      <p className="text-xs text-gray-500 mb-6">
        Última actualización: {COMPANY.lastUpdate}
      </p>

      <Section title="1. Datos identificativos (Aviso Legal)">
        <p>
          En cumplimiento del art. 10 de la Ley 34/2002 (LSSI-CE), se informa de
          que el titular de VivaLux Tour Manager (en adelante, «la Plataforma»)
          es:
        </p>
        <ul className="list-disc pl-5">
          <li>Denominación: VIVALUX.TOURS</li>
          <li>NIF/CIF: {COMPANY.taxId}</li>
          <li>Domicilio: Brugge, Belgium</li>
          <li>Correo electrónico: info@vivalux.tours</li>
          <li>Teléfono: {COMPANY.phone}</li>
          <li>Datos registrales: {COMPANY.registry}</li>
          <li>Sitio web: vivalux.tours</li>
        </ul>
      </Section>

      <Section title="2. Objeto y aceptación">
        <p>
          Estos términos regulan el acceso y uso de la Plataforma, una
          herramienta para la gestión de viajes y grupos. El registro o uso de
          la Plataforma implica que has leído y aceptas estos términos, la
          Política de Privacidad y la Política de Cookies. Si no estás de
          acuerdo, debes abstenerte de utilizarla.
        </p>
      </Section>

      <Section title="3. Registro y cuenta de usuario">
        <ul className="list-disc pl-5">
          <li>
            Para acceder a determinadas funciones debes crear una cuenta con
            datos veraces, exactos y actualizados, o acceder mediante tu cuenta
            de Google.
          </li>
          <li>
            Eres responsable de custodiar tus credenciales y de toda la
            actividad realizada desde tu cuenta. Debes avisarnos de inmediato
            ante cualquier uso no autorizado.
          </li>
          <li>
            Debes ser mayor de 14 años (o contar con autorización de tus
            representantes legales) para registrarte.
          </li>
          <li>
            [AÑADE AQUÍ SI EL ACCESO ESTÁ RESTRINGIDO A DETERMINADOS USUARIOS,
            EMPRESAS O INVITACIONES].
          </li>
        </ul>
      </Section>

      <Section title="4. Normas de uso">
        <p>
          El usuario se compromete a utilizar la Plataforma de buena fe y a no:
        </p>
        <ul className="list-disc pl-5">
          <li>
            Usarla con fines ilícitos, fraudulentos o contrarios a la ley, la
            moral o el orden público.
          </li>
          <li>
            Introducir virus, código malicioso o realizar acciones que dañen,
            sobrecarguen o deterioren el servicio.
          </li>
          <li>
            Intentar acceder sin autorización a cuentas, sistemas o datos de
            otros usuarios.
          </li>
          <li>
            Suplantar la identidad de otra persona o facilitar datos falsos.
          </li>
          <li>
            Introducir datos personales de terceros sin estar legitimado para
            ello conforme a la normativa de protección de datos.
          </li>
        </ul>
        <p>
          Nos reservamos el derecho de suspender o cancelar cuentas que
          incumplan estos términos, sin perjuicio de otras acciones legales.
        </p>
      </Section>

      <Section title="5. Servicio y disponibilidad">
        <p>
          Hacemos esfuerzos razonables para que la Plataforma esté disponible y
          funcione correctamente, pero no garantizamos un servicio
          ininterrumpido ni libre de errores. Podremos realizar tareas de
          mantenimiento, modificar, suspender o retirar funcionalidades,
          informando con antelación razonable cuando sea posible.
        </p>
      </Section>

      <Section title="6. Condiciones económicas">
        <p>
          [INDICA SI EL SERVICIO ES GRATUITO O DE PAGO. Si es de pago, detalla
          precios (IVA incluido), formas de pago, facturación, renovación,
          derecho de desistimiento de 14 días conforme al RDL 1/2007 y su
          excepción cuando proceda, y política de reembolsos.]
        </p>
      </Section>

      <Section title="7. Propiedad intelectual e industrial">
        <p>
          Todos los contenidos de la Plataforma (diseño, código, textos,
          logotipos, marcas, imágenes y bases de datos) son titularidad de{" "}
          {COMPANY.name} o de terceros que han autorizado su uso, y están
          protegidos por la normativa de propiedad intelectual e industrial. Se
          prohíbe su reproducción, distribución, comunicación pública o
          transformación sin autorización expresa, salvo lo permitido por la
          ley.
        </p>
        <p>
          Los contenidos que el usuario introduzca siguen siendo de su
          titularidad; el usuario concede a {COMPANY.name} una licencia no
          exclusiva y limitada, necesaria únicamente para prestar el servicio.
        </p>
      </Section>

      <Section title="8. Protección de datos">
        <p>
          El tratamiento de tus datos personales se rige por nuestra Política de
          Privacidad, conforme al RGPD y la LOPDGDD.
        </p>
      </Section>

      <Section title="9. Responsabilidad">
        <p>
          {COMPANY.name} no será responsable de los daños derivados de un uso
          indebido de la Plataforma por el usuario, de fallos o interrupciones
          ajenos a su control (incluidos los de proveedores de internet o de
          terceros), ni de la exactitud de los datos introducidos por los
          usuarios. Nada de lo dispuesto limita la responsabilidad que no pueda
          excluirse conforme a la ley, en particular frente a consumidores y
          usuarios en caso de dolo o negligencia grave.
        </p>
      </Section>

      <Section title="10. Enlaces a terceros">
        <p>
          La Plataforma puede contener enlaces a sitios de terceros (por
          ejemplo, Google). No controlamos esos sitios ni asumimos
          responsabilidad por sus contenidos o políticas.
        </p>
      </Section>

      <Section title="11. Modificaciones">
        <p>
          Podemos modificar estos términos por motivos legales, técnicos o de
          negocio. Publicaremos la versión actualizada con su fecha y, si el
          cambio es sustancial, te lo comunicaremos. El uso continuado de la
          Plataforma tras la modificación supone su aceptación.
        </p>
      </Section>

      <Section title="12. Duración y terminación">
        <p>
          Estos términos se mantienen vigentes mientras uses la Plataforma.
          Puedes dar de baja tu cuenta en cualquier momento. Nosotros podremos
          suspender o cancelar el acceso en caso de incumplimiento.
        </p>
      </Section>

      <Section title="13. Resolución de conflictos, ley aplicable y jurisdicción">
        <p>
          Estos términos se rigen por la legislación española. Si eres
          consumidor, podrás acudir a los juzgados y tribunales de tu domicilio
          y beneficiarte de las normas imperativas de protección de consumidores
          de tu país de residencia. En los demás casos, las partes se someten a
          los juzgados y tribunales de {COMPANY.jurisdiction}.
        </p>
        <p>
          De acuerdo con el Reglamento (UE) 524/2013, te informamos de que la
          Comisión Europea pone a disposición una plataforma de resolución de
          litigios en línea:{" "}
          <a
            href="https://ec.europa.eu/consumers/odr"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--primary)] underline"
          >
            ec.europa.eu/consumers/odr
          </a>
          .
        </p>
      </Section>

      <Section title="14. Contacto">
        <p>
          Para cualquier duda sobre estos términos puedes escribirnos a{" "}
          {COMPANY.email}.
        </p>
      </Section>
    </article>
  );
}
