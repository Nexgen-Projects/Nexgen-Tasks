import Link from "next/link";
import LegalPageShell from "@/components/legal/LegalPageShell";
import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_SERVICE_NAME,
  PRIVACY_VERSION,
} from "@/lib/legal";

export default function PrivacidadePage() {
  return (
    <LegalPageShell
      documentId="privacidade"
      title="Política de Privacidade"
      subtitle="Como tratamos seus dados pessoais, em conformidade com a LGPD."
      version={PRIVACY_VERSION}
    >
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          1. Quem somos e escopo
        </h2>
        <p className="text-[var(--subText)]">
          Esta Política de Privacidade descreve como o {LEGAL_SERVICE_NAME}{" "}
          coleta, usa, armazena, compartilha e protege dados pessoais. Ela se
          aplica a visitantes e a usuários cadastrados e segue a Lei Geral de
          Proteção de Dados Pessoais (Lei nº 13.709/2018, LGPD).
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          2. Dados que coletamos
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-[var(--subText)]">
          <li>
            <strong className="text-[var(--text)]">Dados de cadastro:</strong>{" "}
            nome, e-mail e, quando aplicável, foto de perfil fornecida pelo
            Google.
          </li>
          <li>
            <strong className="text-[var(--text)]">Dados de autenticação:</strong>{" "}
            senha armazenada em formato de hash e identificadores de sessão.
          </li>
          <li>
            <strong className="text-[var(--text)]">Dados de uso:</strong>{" "}
            tarefas, agenda, backlog, anotações, preferências de tema e fuso
            horário.
          </li>
          <li>
            <strong className="text-[var(--text)]">Dados de gamificação:</strong>{" "}
            XP, nível, sequências, conquistas, moedas internas e histórico de
            transações.
          </li>
          <li>
            <strong className="text-[var(--text)]">Dados de pagamento:</strong>{" "}
            identificador do pedido, pacote, valor, status e identificador do
            pagamento. Não armazenamos dados de cartão.
          </li>
          <li>
            <strong className="text-[var(--text)]">Dados técnicos:</strong>{" "}
            informações de inscrição em notificações push e registros de acesso
            necessários à segurança.
          </li>
        </ul>
        <p className="text-[var(--subText)]">
          Não solicitamos dados sensíveis, como origem racial, convicção
          religiosa, opinião política, saúde ou biometria. Evite inserir esse
          tipo de informação em tarefas ou notas.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          3. Como usamos os dados
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-[var(--subText)]">
          <li>criar e autenticar sua conta;</li>
          <li>fornecer as funcionalidades de tarefas, agenda, backlog e notas;</li>
          <li>calcular XP, níveis, sequências, conquistas e moedas internas;</li>
          <li>personalizar temas e preferências;</li>
          <li>enviar notificações que você tenha habilitado;</li>
          <li>prevenir fraude, abuso e garantir a segurança do serviço;</li>
          <li>cumprir obrigações legais e regulatórias.</li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          4. Bases legais
        </h2>
        <p className="text-[var(--subText)]">
          Tratamos dados com base na execução de contrato ou de procedimentos
          preliminares (art. 7º, V, da LGPD), no cumprimento de obrigação legal
          (art. 7º, II), no legítimo interesse para segurança e melhoria do
          serviço (art. 7º, IX) e, quando necessário, no consentimento do titular
          (art. 7º, I).
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          5. Compartilhamento e operadores
        </h2>
        <p className="text-[var(--subText)]">
          Não vendemos dados pessoais. Compartilhamos apenas o necessário com
          operadores que ajudam a operar o serviço, como:
        </p>
        <ul className="list-disc space-y-2 pl-5 text-[var(--subText)]">
          <li>
            <strong className="text-[var(--text)]">Google OAuth:</strong> para
            autenticação de usuários que escolhem entrar com Google;
          </li>
          <li>
            <strong className="text-[var(--text)]">Vercel:</strong> para
            hospedagem e entrega da aplicação;
          </li>
          <li>
            <strong className="text-[var(--text)]">Provedor de banco de dados:</strong>{" "}
            servidor PostgreSQL contratado para armazenar os dados do
            aplicativo;
          </li>
          <li>
            <strong className="text-[var(--text)]">Serviços de push:</strong>{" "}
            para entregar notificações quando você as habilita.
          </li>
          <li>
            <strong className="text-[var(--text)]">Mercado Pago:</strong> para
            processar pagamentos de pacotes de moedas com dinheiro real.
          </li>
        </ul>
        <p className="text-[var(--subText)]">
          Esses operadores tratam dados conforme suas próprias políticas e
          contratos de proteção de dados. Também podemos divulgar informações por
          determinação legal ou judicial.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          6. Pagamentos
        </h2>
        <p className="text-[var(--subText)]">
          Quando você compra um pacote de moedas com dinheiro real, o pagamento
          é processado pelo Mercado Pago. Para viabilizar a cobrança,
          compartilhamos com o Mercado Pago nome, e-mail, identificador do
          pedido, descrição e valor do pacote, além do status do pagamento.
        </p>
        <p className="text-[var(--subText)]">
          <strong className="text-[var(--text)]">
            Não armazenamos números de cartão, códigos de segurança (CVV) ou
            dados bancários:
          </strong>{" "}
          essas informações são tratadas diretamente pelo Mercado Pago. Em
          nossos servidores guardamos o identificador do pedido, o identificador
          do pagamento, o pacote, o valor, o status e a data do crédito, para
          auditoria, prevenção a fraude, atendimento e cumprimento de
          obrigações legais e fiscais.
        </p>
        <p className="text-[var(--subText)]">
          A base legal é a execução do contrato (art. 7º, V, da LGPD) e o
          cumprimento de obrigação legal (art. 7º, II).
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          7. Cookies e sessão
        </h2>
        <p className="text-[var(--subText)]">
          Usamos cookies estritamente necessários para manter sua sessão
          autenticada e para preferências de tema. Não usamos cookies de
          publicidade comportamental nesta versão. Você pode bloquear cookies no
          navegador, mas isso pode impedir o login e o funcionamento do serviço.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          8. Armazenamento e segurança
        </h2>
        <p className="text-[var(--subText)]">
          Os dados são armazenados em servidores PostgreSQL e transmitidos por
          conexões criptografadas (HTTPS). Senhas são protegidas com hash
          bcrypt e não são armazenadas em texto puro. Adotamos medidas técnicas e
          administrativas razoáveis, mas nenhum sistema é totalmente imune a
          incidentes; em caso de incidente relevante, comunicaremos os titulares
          e a autoridade competente conforme a LGPD.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          9. Retenção dos dados
        </h2>
        <p className="text-[var(--subText)]">
          Mantemos os dados enquanto sua conta existir e pelo período necessário
          ao cumprimento de obrigações legais, à resolução de disputas e à
          segurança. Após a exclusão da conta, os dados pessoais são eliminados ou
          anonimizados, salvo quando a lei exigir retenção por prazo específico.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          10. Direitos do titular
        </h2>
        <p className="text-[var(--subText)]">
          Nos termos da LGPD, você pode solicitar:
        </p>
        <ul className="list-disc space-y-2 pl-5 text-[var(--subText)]">
          <li>confirmação da existência de tratamento;</li>
          <li>acesso aos dados;</li>
          <li>correção de dados incompletos, inexatos ou desatualizados;</li>
          <li>anonimização, bloqueio ou eliminação de dados desnecessários;</li>
          <li>portabilidade, quando aplicável;</li>
          <li>eliminação dos dados tratados com consentimento;</li>
          <li>informação sobre compartilhamentos;</li>
          <li>revogação do consentimento.</li>
        </ul>
        <p className="text-[var(--subText)]">
          Para exercer seus direitos, envie um e-mail para{" "}
          <a
            href={`mailto:${LEGAL_CONTACT_EMAIL}`}
            className="font-semibold text-[var(--primary)] underline-offset-2 hover:underline"
          >
            {LEGAL_CONTACT_EMAIL}
          </a>
          . Responderemos dentro dos prazos legais.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          11. Exclusão de conta
        </h2>
        <p className="text-[var(--subText)]">
          Você pode excluir sua conta a qualquer momento na página{" "}
          <Link
            href="/profile"
            className="font-semibold text-[var(--primary)] underline-offset-2 hover:underline"
          >
            Meu Perfil
          </Link>
          , na seção Zona de Perigo. A exclusão remove sua conta e os dados
          associados ao aplicativo, como tarefas, agenda, backlog, notas,
          histórico de gamificação e transações de moedas. Alguns registros podem
          ser mantidos pelo prazo legal aplicável.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          12. Transferência internacional
        </h2>
        <p className="text-[var(--subText)]">
          Alguns provedores podem processar dados fora do Brasil. Nesses casos,
          buscamos garantir que a transferência ocorra para países com nível de
          proteção adequado ou mediante cláusulas contratuais e salvaguardas
          previstas na LGPD.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          13. Menores de idade
        </h2>
        <p className="text-[var(--subText)]">
          O serviço não é direcionado a menores de 18 anos sem o consentimento e
          a supervisão de um responsável legal. Se identificarmos conta criada em
          desacordo com esta regra, poderemos suspendê-la ou excluí-la.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          14. Alterações desta política
        </h2>
        <p className="text-[var(--subText)]">
          Podemos atualizar esta Política para refletir mudanças no tratamento de
          dados ou na legislação. A versão vigente e a data de atualização ficam
          sempre nesta página. Mudanças relevantes podem ser comunicadas no
          aplicativo.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">15. Contato</h2>
        <p className="text-[var(--subText)]">
          Para dúvidas, solicitações ou exercício de direitos relacionados a
          dados pessoais, fale com o encarregado de dados pelo e-mail{" "}
          <a
            href={`mailto:${LEGAL_CONTACT_EMAIL}`}
            className="font-semibold text-[var(--primary)] underline-offset-2 hover:underline"
          >
            {LEGAL_CONTACT_EMAIL}
          </a>
          .
        </p>
      </section>
    </LegalPageShell>
  );
}
