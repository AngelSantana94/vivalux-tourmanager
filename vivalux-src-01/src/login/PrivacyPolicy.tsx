// Política de Privacidad — conforme al Reglamento (UE) 2016/679 (RGPD)
// y a la Ley Orgánica 3/2018 (LOPDGDD).
// Rellena los datos entre corchetes en el objeto COMPANY.

const COMPANY = {
  name: "[NOMBRE O RAZÓN SOCIAL]",
  taxId: "[NIF/CIF]",
  address: "[DIRECCIÓN POSTAL COMPLETA]",
  email: "[EMAIL DE CONTACTO PRIVACIDAD]",
  registry: "[DATOS DE INSCRIPCIÓN EN EL REGISTRO MERCANTIL, SI APLICA]",
  dpo: "[DELEGADO DE PROTECCIÓN DE DATOS (si procede) o 'No se ha designado DPD']",
  website: "[https://TU-DOMINIO.com]",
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

export default function PrivacyPolicy() {
  return (
    <article className="max-w-3xl mx-auto px-5 py-8 text-gray-800">
      <h1 className="font-serif text-2xl text-gray-900 font-semibold mb-1">
        Política de Privacidad
      </h1>
      <p className="text-xs text-gray-500 mb-6">
        Última actualización: {COMPANY.lastUpdate}
      </p>

      <Section title="1. Responsable del tratamiento">
        <p>
          El responsable del tratamiento de tus datos personales es{" "}
          <strong>VIVALUX.TOURS</strong> (en adelante, «VivaLux» o «el
          Responsable»), con NIF/CIF {COMPANY.taxId} y domicilio en{" "}
          Brugge, Belgium.
        </p>
        <ul className="list-disc pl-5">
          <li>Correo electrónico de contacto: info@vivalux.tours</li>
          <li>Datos registrales: {COMPANY.registry}</li>
          <li>Delegado de Protección de Datos: {COMPANY.dpo}</li>
          <li>Sitio web: vivalux.tours</li>
        </ul>
      </Section>

      <Section title="2. Normativa aplicable">
        <p>
          Esta política se rige por el Reglamento (UE) 2016/679 del Parlamento
          Europeo y del Consejo, de 27 de abril de 2016 (RGPD); la Ley Orgánica
          3/2018, de 5 de diciembre, de Protección de Datos Personales y
          garantía de los derechos digitales (LOPDGDD); y la Ley 34/2002, de 11
          de julio, de servicios de la sociedad de la información y de comercio
          electrónico (LSSI-CE).
        </p>
      </Section>

      <Section title="3. Datos personales que tratamos">
        <p>Según cómo utilices la plataforma, podemos tratar los siguientes datos:</p>
        <ul className="list-disc pl-5">
          <li>
            <strong>Datos de registro:</strong> nombre, dirección de correo
            electrónico, contraseña (almacenada de forma cifrada) e idioma
            preferido.
          </li>
          <li>
            <strong>Datos de acceso con Google:</strong> si eliges iniciar
            sesión con Google, recibimos tu nombre, dirección de correo
            electrónico y, en su caso, imagen de perfil, únicamente para crear
            y gestionar tu cuenta. No accedemos a otros datos de tu cuenta de
            Google.
          </li>
          <li>
            <strong>Datos de uso y técnicos:</strong> dirección IP, tipo de
            dispositivo y navegador, fecha y hora de acceso y registros de
            seguridad.
          </li>
          <li>
            <strong>Datos de la actividad en la plataforma:</strong>{" "}
            [DESCRIBE AQUÍ LOS DATOS QUE SE GESTIONAN: grupos, viajes,
            participantes, reservas, etc.].
          </li>
        </ul>
        <p>
          No solicitamos datos de categorías especiales (art. 9 RGPD) salvo que
          sea estrictamente necesario y con tu consentimiento explícito.
        </p>
      </Section>

      <Section title="4. Finalidades y base jurídica">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border border-gray-200">
            <thead className="bg-gray-50 text-left">
              <tr>
                <th className="p-2 border-b">Finalidad</th>
                <th className="p-2 border-b">Base jurídica (art. 6 RGPD)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="p-2 border-b align-top">
                  Crear y gestionar tu cuenta de usuario y prestarte el servicio.
                </td>
                <td className="p-2 border-b align-top">
                  Ejecución de un contrato o medidas precontractuales (art.
                  6.1.b).
                </td>
              </tr>
              <tr>
                <td className="p-2 border-b align-top">
                  Garantizar la seguridad de la plataforma y prevenir fraudes o
                  usos indebidos.
                </td>
                <td className="p-2 border-b align-top">
                  Interés legítimo del Responsable (art. 6.1.f).
                </td>
              </tr>
              <tr>
                <td className="p-2 border-b align-top">
                  Atender consultas, solicitudes de soporte y ejercicio de
                  derechos.
                </td>
                <td className="p-2 border-b align-top">
                  Interés legítimo y cumplimiento de obligaciones legales (art.
                  6.1.c y 6.1.f).
                </td>
              </tr>
              <tr>
                <td className="p-2 border-b align-top">
                  Cumplir obligaciones legales (fiscales, contables, atención a
                  requerimientos de autoridades).
                </td>
                <td className="p-2 border-b align-top">
                  Obligación legal (art. 6.1.c).
                </td>
              </tr>
              <tr>
                <td className="p-2 align-top">
                  Enviar comunicaciones comerciales o novedades, solo si lo has
                  aceptado.
                </td>
                <td className="p-2 align-top">
                  Consentimiento (art. 6.1.a), revocable en cualquier momento.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="5. Plazo de conservación">
        <p>
          Conservaremos tus datos mientras mantengas tu cuenta activa. Cuando la
          elimines o solicites la supresión, los bloquearemos durante los plazos
          de prescripción de posibles responsabilidades legales y los
          suprimiremos después. Los datos tratados con base en tu consentimiento
          se conservarán hasta que lo retires. Los registros técnicos de
          seguridad se conservarán durante [PLAZO, p. ej. 12 meses].
        </p>
      </Section>

      <Section title="6. Destinatarios y encargados del tratamiento">
        <p>
          No vendemos tus datos. Podremos comunicarlos a terceros únicamente
          cuando sea necesario para prestar el servicio o exista obligación
          legal:
        </p>
        <ul className="list-disc pl-5">
          <li>
            Proveedores de servicios que actúan como encargados del tratamiento
            (alojamiento, autenticación, base de datos, correo electrónico):{" "}
            [LISTA DE PROVEEDORES].
          </li>
          <li>
            Google Ireland Limited, cuando eliges iniciar sesión con Google.
          </li>
          <li>
            Administraciones públicas, jueces y tribunales y Fuerzas y Cuerpos
            de Seguridad cuando exista obligación legal.
          </li>
        </ul>
        <p>
          Con todos los encargados hemos suscrito o suscribiremos el
          correspondiente contrato conforme al art. 28 RGPD.
        </p>
      </Section>

      <Section title="7. Transferencias internacionales">
        <p>
          Si algún proveedor trata datos fuera del Espacio Económico Europeo, la
          transferencia se realizará con garantías adecuadas conforme al
          Capítulo V del RGPD (decisión de adecuación de la Comisión Europea,
          como el Marco de Privacidad de Datos UE-EE. UU., o cláusulas
          contractuales tipo). Puedes solicitar más información en{" "}
          {COMPANY.email}.
        </p>
      </Section>

      <Section title="8. Tus derechos">
        <p>Puedes ejercer en cualquier momento los siguientes derechos:</p>
        <ul className="list-disc pl-5">
          <li>Acceso a tus datos personales.</li>
          <li>Rectificación de datos inexactos o incompletos.</li>
          <li>Supresión («derecho al olvido»).</li>
          <li>Limitación del tratamiento.</li>
          <li>Oposición al tratamiento.</li>
          <li>Portabilidad de tus datos.</li>
          <li>
            Retirada del consentimiento, sin que afecte a la licitud del
            tratamiento previo.
          </li>
          <li>No ser objeto de decisiones individuales automatizadas.</li>
        </ul>
        <p>
          Para ejercerlos, escribe a {COMPANY.email} indicando el derecho que
          deseas ejercer y acreditando tu identidad. Responderemos en el plazo
          máximo de un mes, prorrogable conforme al RGPD.
        </p>
        <p>
          Si consideras que tus derechos no han sido atendidos, puedes presentar
          una reclamación ante la{" "}
          <strong>Agencia Española de Protección de Datos (AEPD)</strong>,
          C/ Jorge Juan, 6, 28001 Madrid —{" "}
          <a
            href="https://www.aepd.es"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--primary)] underline"
          >
            www.aepd.es
          </a>
          —, o ante la autoridad de control de tu país de residencia.
        </p>
      </Section>

      <Section title="9. Seguridad">
        <p>
          Aplicamos medidas técnicas y organizativas apropiadas para proteger
          tus datos frente a accesos no autorizados, pérdida o alteración,
          entre ellas cifrado de contraseñas, comunicaciones seguras (HTTPS) y
          control de accesos. En caso de violación de la seguridad que suponga
          un riesgo para tus derechos, lo notificaremos a la AEPD y, cuando
          proceda, a ti, en los términos de los arts. 33 y 34 RGPD.
        </p>
      </Section>

      <Section title="10. Menores de edad">
        <p>
          La plataforma está dirigida a personas mayores de 14 años. Si eres
          menor de esa edad, el tratamiento solo será lícito con el
          consentimiento de tus padres o tutores legales (art. 7 LOPDGDD).
          Si detectamos que hemos recogido datos de un menor sin la
          autorización requerida, los eliminaremos.
        </p>
      </Section>

      <Section title="11. Cookies">
        <p>
          Utilizamos cookies y tecnologías similares. Puedes consultar el
          detalle en nuestra Política de Cookies.
        </p>
      </Section>

      <Section title="12. Modificaciones">
        <p>
          Podemos actualizar esta política para adaptarla a cambios legales o
          del servicio. Publicaremos la versión vigente con su fecha de
          actualización y, si los cambios son relevantes, te lo comunicaremos
          por un medio adecuado.
        </p>
      </Section>
    </article>
  );
}