import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import PublicFooter from '@/src/components/PublicFooter';
import { CONTACT_EMAIL, PRIVACY_UPDATED_AT, SITE_NAME, SITE_URL } from '@/src/config/site';

export default function PrivacyPage() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <div className="flex-1 w-full max-w-3xl mx-auto px-6 py-10">
        <Link to="/materiais" className="inline-flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors mb-6">
          <ArrowLeft className="w-4 h-4" />
          Voltar
        </Link>

        <h1 className="font-display text-3xl font-bold text-white mb-2">Política de Privacidade</h1>
        <p className="text-xs text-gray-500 mb-8">Última atualização: {PRIVACY_UPDATED_AT}</p>

        <div className="space-y-6 text-sm text-gray-300 leading-relaxed">
          <p>
            Esta Política de Privacidade explica como a {SITE_NAME} ({SITE_URL}) coleta, usa, armazena e
            protege os seus dados pessoais. Ao usar o site, você concorda com as práticas descritas aqui.
          </p>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">1. Quais dados coletamos</h2>
            <ul className="list-disc pl-6 space-y-1">
              <li><strong>Dados de cadastro:</strong> nome, e-mail, nome de usuário, telefone (opcional) e foto de perfil.</li>
              <li><strong>Conteúdo enviado:</strong> mensagens, respostas, comentários, votos e demais publicações na comunidade.</li>
              <li><strong>Dados de uso:</strong> páginas acessadas, interações, data e hora de acesso e informações técnicas do dispositivo.</li>
              <li><strong>Dados de autenticação:</strong> identificadores gerados pelo login com Google ou por link mágico enviado ao seu e-mail.</li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">2. Como usamos os dados</h2>
            <ul className="list-disc pl-6 space-y-1">
              <li>Criar e manter sua conta e permitir o acesso à comunidade.</li>
              <li>Exibir e organizar o conteúdo publicado por você e por outros membros.</li>
              <li>Liberar materiais e cursos conforme o seu vínculo de aluno.</li>
              <li>Enviar comunicações transacionais, como links de acesso e avisos da conta.</li>
              <li>Medir uso e melhorar a experiência do site.</li>
              <li>Prevenir fraude, abuso e violações dos Termos de Uso.</li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">3. Base legal (LGPD)</h2>
            <p>
              Tratamos seus dados com base na execução do contrato de uso do site, no legítimo interesse
              pela segurança e melhoria do serviço e, quando necessário, no seu consentimento. Você pode
              revogar o consentimento a qualquer momento.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">4. Compartilhamento</h2>
            <p>
              Não vendemos seus dados. Compartilhamos apenas com prestadores necessários para o serviço
              funcionar, por exemplo: Supabase (banco de dados e autenticação), Vercel (hospedagem),
              provedores de e-mail transacional e ferramentas de análise.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">5. Cookies e publicidade</h2>
            <p>
              Usamos cookies e tecnologias semelhantes para manter sua sessão ativa, lembrar preferências
              e medir audiência. Também exibimos anúncios do Google AdSense.
            </p>
            <ul className="list-disc pl-6 space-y-1 mt-2">
              <li>
                Fornecedores terceiros, incluindo o Google, usam cookies para exibir anúncios com base
                em visitas anteriores a este e a outros sites.
              </li>
              <li>
                O cookie de publicidade do Google permite que ele e seus parceiros exibam anúncios aos
                usuários com base na navegação. Você pode desativar a publicidade personalizada em{' '}
                <a
                  href="https://adssettings.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent-lilac hover:underline"
                >
                  Configurações de Anúncios do Google
                </a>
                .
              </li>
              <li>
                Você também pode desativar cookies de fornecedores terceiros em{' '}
                <a
                  href="https://www.aboutads.info/choices/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent-lilac hover:underline"
                >
                  www.aboutads.info/choices
                </a>
                .
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">6. Segurança e retenção</h2>
            <p>
              Adotamos medidas técnicas e organizacionais para proteger seus dados, incluindo controle de
              acesso e conexões criptografadas. Mantemos os dados enquanto sua conta estiver ativa ou
              enquanto forem necessários para cumprir obrigações legais. Depois disso, são excluídos ou
              anonimizados.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">7. Seus direitos</h2>
            <p>
              Você pode solicitar acesso, correção, portabilidade, anonimização ou exclusão dos seus dados,
              além de informações sobre o compartilhamento. Para exercer qualquer direito, envie um e-mail
              para <a href={`mailto:${CONTACT_EMAIL}`} className="text-accent-lilac hover:underline">{CONTACT_EMAIL}</a>.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">8. Menores de idade</h2>
            <p>
              O site não é destinado a menores de 18 anos. Não coletamos intencionalmente dados de
              crianças ou adolescentes. Se identificarmos esse tipo de cadastro, a conta será removida.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">9. Alterações</h2>
            <p>
              Podemos atualizar esta política periodicamente. A data de atualização no topo indica a
              versão vigente. Recomendamos revisar esta página de tempos em tempos.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">10. Contato</h2>
            <p>
              Dúvidas sobre privacidade? Fale com a gente em{' '}
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-accent-lilac hover:underline">{CONTACT_EMAIL}</a>.
            </p>
          </section>
        </div>
      </div>
      <PublicFooter />
    </div>
  );
}
