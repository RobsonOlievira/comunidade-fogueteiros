import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import PublicFooter from '@/src/components/PublicFooter';
import { CONTACT_EMAIL, SITE_NAME, TERMS_UPDATED_AT } from '@/src/config/site';

export default function TermsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <div className="flex-1 w-full max-w-3xl mx-auto px-6 py-10">
        <Link to="/materiais" className="inline-flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors mb-6">
          <ArrowLeft className="w-4 h-4" />
          Voltar
        </Link>

        <h1 className="font-display text-3xl font-bold text-white mb-2">Termos de Uso</h1>
        <p className="text-xs text-gray-500 mb-8">Última atualização: {TERMS_UPDATED_AT}</p>

        <div className="space-y-6 text-sm text-gray-300 leading-relaxed">
          <p>
            Bem-vindo à {SITE_NAME}. Estes Termos de Uso regulam o acesso e a utilização do site, da
            comunidade e dos materiais disponibilizados. Ao criar uma conta ou usar o site, você concorda
            integralmente com estas regras.
          </p>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">1. Cadastro e conta</h2>
            <ul className="list-disc pl-6 space-y-1">
              <li>Você é responsável pela veracidade das informações fornecidas.</li>
              <li>Mantenha o acesso ao seu e-mail seguro, pois ele é usado para autenticação.</li>
              <li>É proibido criar contas falsas, duplicadas ou em nome de terceiros sem autorização.</li>
              <li>Contas podem ser suspensas ou encerradas em caso de violação destes Termos.</li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">2. Uso permitido</h2>
            <p>
              O site deve ser usado para fins pessoais e legítimos de aprendizado, networking e troca de
              conhecimento. Você se compromete a não:
            </p>
            <ul className="list-disc pl-6 space-y-1 mt-2">
              <li>Publicar conteúdo ilegal, ofensivo, discriminatório, difamatório ou que viole direitos de terceiros.</li>
              <li>Enviar spam, propaganda não autorizada, correntes ou golpes.</li>
              <li>Divulgar dados pessoais de terceiros sem consentimento.</li>
              <li>Tentar acessar áreas restritas, burlar limites de acesso ou comprometer a segurança do site.</li>
              <li>Copiar, revender ou redistribuir materiais pagos ou exclusivos.</li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">3. Conteúdo publicado</h2>
            <p>
              O conteúdo que você publica continua sendo seu. Ao publicar, você concede à {SITE_NAME} uma
              licença não exclusiva para armazenar, exibir e distribuir esse conteúdo dentro do site.
              Podemos remover conteúdo que viole estes Termos ou a legislação aplicável.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">4. Materiais e cursos</h2>
            <p>
              Materiais gratuitos podem exigir cadastro. Materiais e cursos pagos são liberados conforme o
              vínculo de aluno. O acesso é pessoal e intransferível.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">5. Propriedade intelectual</h2>
            <p>
              A marca, o layout, os textos e os materiais produzidos pela {SITE_NAME} são protegidos por
              direitos autorais. É proibido reproduzir, distribuir ou criar obras derivadas sem autorização
              por escrito.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">6. Publicidade</h2>
            <p>
              O site pode exibir anúncios de terceiros, incluindo Google AdSense. Não controlamos o conteúdo
              dos anúncios. A relação com os anunciantes é de responsabilidade exclusiva deles.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">7. Disponibilidade</h2>
            <p>
              Buscamos manter o site disponível, mas ele pode ficar fora do ar por manutenção, falhas de
              terceiros ou motivos técnicos. Não garantimos disponibilidade ininterrupta.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">8. Limitação de responsabilidade</h2>
            <p>
              O conteúdo da comunidade é informativo e não substitui orientação profissional. Não nos
              responsabilizamos por decisões tomadas com base em informações publicadas por membros.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">9. Alterações dos Termos</h2>
            <p>
              Podemos alterar estes Termos a qualquer momento. A versão vigente é sempre a publicada nesta
              página, com a data de atualização no topo. O uso contínuo após mudanças representa aceitação.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-white mb-2">10. Contato</h2>
            <p>
              Em caso de dúvidas, envie um e-mail para{' '}
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-accent-lilac hover:underline">{CONTACT_EMAIL}</a>.
            </p>
          </section>
        </div>
      </div>
      <PublicFooter />
    </div>
  );
}
