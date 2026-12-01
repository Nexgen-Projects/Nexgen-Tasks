import LegalPageShell from "@/components/legal/LegalPageShell";
import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_SERVICE_NAME,
  TERMS_VERSION,
} from "@/lib/legal";

export default function TermosPage() {
  return (
    <LegalPageShell
      documentId="termos"
      title="Termos de Uso"
      subtitle="As regras para usar o Nexgen Tasks com segurança e transparência."
      version={TERMS_VERSION}
    >
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          1. Aceitação dos termos
        </h2>
        <p className="text-[var(--subText)]">
          Ao criar uma conta, acessar ou usar o {LEGAL_SERVICE_NAME}, você
          declara que leu, entendeu e concorda com estes Termos de Uso e com a
          Política de Privacidade. Se não concordar, não utilize o serviço.
        </p>
        <p className="text-[var(--subText)]">
          O aceite é registrado na sua conta com a data e a versão deste
          documento. Contas criadas antes desta versão continuam válidas e não
          são bloqueadas; o aceite passa a ser registrado nos novos cadastros e
          no primeiro acesso de novas contas.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          2. Descrição do serviço
        </h2>
        <p className="text-[var(--subText)]">
          O {LEGAL_SERVICE_NAME} é uma aplicação de organização pessoal que
          reúne tarefas, agenda semanal, backlog, anotações e recursos de
          gamificação, como XP, níveis, sequências, conquistas e moedas
          internas. O serviço é fornecido no modelo de software como serviço
          (SaaS), acessível por navegador.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          3. Conta e segurança
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-[var(--subText)]">
          <li>
            Você é responsável pela veracidade das informações fornecidas e por
            manter a confidencialidade da sua senha.
          </li>
          <li>
            O acesso pode ser feito por e-mail e senha ou por autenticação com
            uma conta Google. No segundo caso, valem também as políticas do
            provedor.
          </li>
          <li>
            Você deve nos comunicar imediatamente qualquer uso não autorizado da
            sua conta.
          </li>
          <li>
            É proibido compartilhar a conta, vender o acesso ou criar contas com
            dados falsos.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          4. Uso aceitável
        </h2>
        <p className="text-[var(--subText)]">
          Você concorda em não usar o serviço para:
        </p>
        <ul className="list-disc space-y-2 pl-5 text-[var(--subText)]">
          <li>
            praticar atos ilícitos, violar direitos de terceiros ou armazenar
            conteúdo ilegal;
          </li>
          <li>
            tentar acessar contas, dados ou áreas restritas sem autorização;
          </li>
          <li>
            explorar falhas, automatizar acessos abusivos, fazer scraping ou
            sobrecarregar a infraestrutura;
          </li>
          <li>
            copiar, modificar, distribuir ou fazer engenharia reversa do
            software, salvo quando a lei permitir;
          </li>
          <li>
            usar o serviço para enviar spam, malware ou conteúdo enganoso.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          5. Conteúdo do usuário
        </h2>
        <p className="text-[var(--subText)]">
          Você mantém a titularidade do conteúdo que cria no {LEGAL_SERVICE_NAME},
          como tarefas, notas, agenda e itens de backlog. Ao usar o serviço, você
          nos concede apenas a licença necessária para armazenar, processar e
          exibir esse conteúdo para você. Você é responsável pelo conteúdo que
          insere e por não violar direitos de terceiros.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          6. Gamificação, XP, níveis e moedas virtuais
        </h2>
        <p className="text-[var(--subText)]">
          XP, níveis, sequências, conquistas, temas e moedas internas são
          elementos de motivação e progresso dentro do aplicativo. Eles:
        </p>
        <ul className="list-disc space-y-2 pl-5 text-[var(--subText)]">
          <li>
            têm natureza <strong className="text-[var(--text)]">exclusivamente virtual</strong>;
          </li>
          <li>
            não possuem valor monetário e{" "}
            <strong className="text-[var(--text)]">não são resgatáveis</strong>{" "}
            em dinheiro ou em qualquer ativo;
          </li>
          <li>
            <strong className="text-[var(--text)]">não são transferíveis</strong>{" "}
            entre contas e não podem ser vendidos ou trocados fora do aplicativo;
          </li>
          <li>
            podem ser ajustados, expirados ou zerados em caso de fraude, abuso,
            erro técnico ou encerramento da conta, respeitando a legislação
            aplicável.
          </li>
        </ul>
        <p className="text-[var(--subText)]">
          As moedas internas não constituem moeda eletrônica, investimento,
          título de crédito ou direito adquirido a pagamento. O saldo é apenas um
          registro de uso dentro do {LEGAL_SERVICE_NAME}.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          7. Compras e pagamentos
        </h2>
        <p className="text-[var(--subText)]">
          Nesta versão, as moedas internas são obtidas por atividades no
          aplicativo. Caso o {LEGAL_SERVICE_NAME} passe a oferecer compras com
          dinheiro real, as condições, preços, formas de pagamento e regras de
          reembolso serão informados antes da contratação, em documento próprio,
          respeitando o Código de Defesa do Consumidor e a legislação aplicável.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          8. Disponibilidade e manutenção
        </h2>
        <p className="text-[var(--subText)]">
          Trabalhamos para manter o serviço disponível, mas ele é fornecido em
          regime de melhor esforço. Pode haver interrupções por manutenção,
          atualizações, falhas de provedores ou casos fortuitos. Não garantimos
          disponibilidade ininterrupta, ausência de erros ou preservação
          permanente de dados além dos prazos descritos na Política de
          Privacidade.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          9. Propriedade intelectual
        </h2>
        <p className="text-[var(--subText)]">
          O software, a marca, o layout, os textos e os elementos visuais do{" "}
          {LEGAL_SERVICE_NAME} pertencem aos seus titulares e são protegidos pela
          legislação de propriedade intelectual. Estes Termos não transferem
          nenhum direito de propriedade a você, apenas o direito de uso pessoal,
          limitado e não exclusivo do serviço.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          10. Suspensão e encerramento
        </h2>
        <p className="text-[var(--subText)]">
          Podemos suspender ou encerrar o acesso em caso de violação destes
          Termos, uso fraudulento, risco à segurança ou determinação legal. Você
          pode encerrar sua conta a qualquer momento pela opção de exclusão
          disponível em seu perfil. O encerramento não gera direito a
          indenização, reembolso de moedas virtuais ou restituição de progresso.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          11. Limitação de responsabilidade
        </h2>
        <p className="text-[var(--subText)]">
          Na máxima extensão permitida pela lei, o {LEGAL_SERVICE_NAME} não se
          responsabiliza por lucros cessantes, perda de oportunidades, decisões
          tomadas com base no conteúdo do aplicativo ou danos indiretos
          decorrentes do uso ou da impossibilidade de uso do serviço. Nada nestes
          Termos limita direitos que a legislação consumerista garanta a você.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          12. Alterações destes termos
        </h2>
        <p className="text-[var(--subText)]">
          Podemos atualizar estes Termos para refletir mudanças no serviço ou na
          lei. A versão vigente e a data de atualização ficam sempre nesta
          página. Mudanças relevantes podem ser comunicadas no aplicativo. O uso
          contínuo após a atualização representa concordância com a nova versão.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">
          13. Legislação e foro
        </h2>
        <p className="text-[var(--subText)]">
          Estes Termos são regidos pelas leis da República Federativa do Brasil.
          Eventuais controvérsias serão resolvidas no foro do domicílio do
          usuário consumidor, quando aplicável, ou no foro competente segundo a
          legislação.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[var(--text)]">14. Contato</h2>
        <p className="text-[var(--subText)]">
          Para dúvidas sobre estes Termos, fale com a equipe pelo e-mail{" "}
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
