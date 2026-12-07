import React, { useCallback, useEffect, useState } from 'react';
import { AppState, BackHandler, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';

import { definirAoBloquear, definirAoExpirar, definirToken, mensagemDeErro, SessaoExpiradaError } from './src/api/client';
import { bloqueioDoPerfil, type BloqueioDaEscola } from './src/assinaturaRegras';
import { esquecerDigitaisDaEscola } from './src/digital/useLeitorDigital';
import { MotorFacialProvider } from './src/face/MotorFacial';
import type { Navegacao, Rota } from './src/navegacao';
import { buscarPerfil, encerrarSessao, renovarSessao } from './src/api/coordenacao';
import { apagarSessao, carregarSessao, salvarSessao } from './src/sessao';
import { precisaRenovar, sairDaConta, sessaoRenovada } from './src/sessaoRegras';
import type { Sessao } from './src/types';
import { Carregando } from './src/ui/componentes';
import { cores } from './src/ui/tema';
import LoginTela from './src/telas/LoginTela';
import InicioTela from './src/telas/InicioTela';
import IdentificarTela from './src/telas/IdentificarTela';
import AlunosTela from './src/telas/AlunosTela';
import AlunoTela from './src/telas/AlunoTela';
import CapturaFacialTela from './src/telas/CapturaFacialTela';
import EscolaPausadaTela from './src/telas/EscolaPausadaTela';
import MensagemTela from './src/telas/MensagemTela';
import RegistrosTela from './src/telas/RegistrosTela';

/**
 * App de biometria da coordenação: entra com a conta da coordenação (a
 * mesma do site), cadastra a biometria dos alunos e identifica cada um na
 * chegada, registrando a presença sozinho no sistema.
 *
 * Telas numa pilha simples, sem biblioteca de navegação; o botão "voltar"
 * do Android desempilha. O motor facial é montado uma vez, aqui, para os
 * modelos já estarem carregados quando a coordenação entrar.
 */
export default function App() {
  const [fontesProntas] = useFonts({
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });
  // undefined: ainda lendo a sessão guardada.
  const [sessao, setSessao] = useState<Sessao | null | undefined>(undefined);
  const [avisoLogin, setAvisoLogin] = useState<string | null>(null);
  const [pilha, setPilha] = useState<Rota[]>([{ nome: 'inicio' }]);
  const [saindo, setSaindo] = useState(false);
  // Escola sem plano pago (403 "assinatura_necessaria"): a sessão fica guardada.
  const [bloqueio, setBloqueio] = useState<BloqueioDaEscola | null>(null);

  useEffect(() => {
    carregarSessao().then((guardada) => {
      definirToken(guardada?.token ?? null);
      setSessao(guardada);
    });
  }, []);

  const encerrar = useCallback(async (aviso: string | null) => {
    await apagarSessao();
    definirToken(null);
    // As digitais baixadas são da escola desta conta: outra conta no mesmo
    // tablet não pode identificar alunos com elas.
    esquecerDigitaisDaEscola();
    setAvisoLogin(aviso);
    setPilha([{ nome: 'inicio' }]);
    setBloqueio(null);
    setSessao(null);
  }, []);

  useEffect(() => {
    definirAoBloquear(setBloqueio);
    return () => definirAoBloquear(null);
  }, []);

  // "Tentar de novo" na tela de pausado: conta/perfil.php continua aberto
  // com a escola bloqueada e diz se o plano já foi regularizado. Devolve o
  // aviso para a tela, ou null quando liberou (as telas voltam e recarregam).
  const conferirPlano = useCallback(async (): Promise<string | null> => {
    try {
      const resposta = await buscarPerfil();
      if (!resposta.sucesso) {
        return resposta.mensagem || 'Não foi possível conferir agora. Tente de novo em instantes.';
      }
      const ainda = bloqueioDoPerfil(resposta.dados);
      if (ainda) {
        setBloqueio(ainda);
        return 'A assinatura continua pendente. Quando a gestão regularizar, toque em "Tentar de novo".';
      }
      setBloqueio(null);
      return null;
    } catch (e) {
      // Sessão desconectada pelo site: o App já voltou para o login.
      if (e instanceof SessaoExpiradaError) return null;
      return mensagemDeErro(e, 'Não foi possível conferir agora. Tente de novo em instantes.');
    }
  }, []);

  useEffect(() => {
    if (saindo) return undefined;
    definirAoExpirar(() => encerrar('Sua sessão terminou. Entre de novo com a conta da coordenação.'));
    return () => definirAoExpirar(null);
  }, [encerrar, saindo]);

  // O 401 de uma sessão já desconectada pelo site não deve mostrar, ao sair,
  // o aviso de sessão terminada: o aviso fica desligado enquanto sai.
  const sair = useCallback(async () => {
    definirAoExpirar(null);
    setSaindo(true);
    await sairDaConta(encerrarSessao, () => encerrar(null));
    setSaindo(false);
  }, [encerrar]);

  // "Manter conectado neste tablet": renova a sessão ao abrir o app, ao voltar
  // para ele e a cada hora com ele aberto, no máximo uma vez por dia. Sem
  // rede ou com o servidor dormindo, tenta de novo na próxima vez; sessão
  // desconectada pelo site responde 401 e o app volta para o login.
  const token = sessao?.token;
  useEffect(() => {
    if (!sessao?.manterConectado) return undefined;
    let ativo = true;
    const tentar = async () => {
      if (!precisaRenovar(sessao)) return;
      try {
        const resposta = await renovarSessao();
        if (!ativo || !resposta.sucesso || !resposta.dados) return;
        const renovada = sessaoRenovada(sessao, resposta.dados);
        await salvarSessao(renovada);
        definirToken(renovada.token);
        setSessao(renovada);
      } catch {
        // Tenta de novo depois.
      }
    };
    void tentar();
    const assinatura = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') void tentar();
    });
    const relogio = setInterval(() => void tentar(), 60 * 60 * 1000);
    return () => {
      ativo = false;
      assinatura.remove();
      clearInterval(relogio);
    };
    // Recomeça só quando o token muda (renovação ou outra conta).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const voltar = useCallback(() => setPilha((atual) => (atual.length > 1 ? atual.slice(0, -1) : atual)), []);

  useEffect(() => {
    const assinatura = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pilha.length > 1 && !bloqueio) {
        voltar();
        return true;
      }
      return false;
    });
    return () => assinatura.remove();
  }, [pilha.length, voltar, bloqueio]);

  let tela: React.ReactNode;
  if (!fontesProntas || sessao === undefined) {
    tela = <Carregando />;
  } else if (saindo) {
    tela = <Carregando texto="Saindo da conta…" />;
  } else if (sessao === null) {
    tela = (
      <LoginTela
        aviso={avisoLogin}
        aoEntrar={(nova) => {
          esquecerDigitaisDaEscola();
          setAvisoLogin(null);
          setPilha([{ nome: 'inicio' }]);
          setBloqueio(null);
          setSessao(nova);
        }}
      />
    );
  } else if (bloqueio) {
    tela = (
      <EscolaPausadaTela
        bloqueio={bloqueio}
        nomeEscola={sessao.nomeEscola}
        aoTentarDeNovo={conferirPlano}
        aoSair={() => void sair()}
      />
    );
  } else {
    const nav: Navegacao = {
      sessao,
      navegar: (rota) => setPilha((atual) => [...atual, rota]),
      voltar,
      sair: () => void sair(),
    };
    const rota = pilha[pilha.length - 1];
    switch (rota.nome) {
      case 'identificar':
        tela = <IdentificarTela nav={nav} />;
        break;
      case 'alunos':
        tela = <AlunosTela nav={nav} />;
        break;
      case 'aluno':
        tela = <AlunoTela key={rota.aluno.id_aluno} nav={nav} aluno={rota.aluno} />;
        break;
      case 'capturaFacial':
        tela = <CapturaFacialTela nav={nav} aluno={rota.aluno} />;
        break;
      case 'mensagem':
        tela = <MensagemTela key={rota.aluno.id_aluno} nav={nav} aluno={rota.aluno} />;
        break;
      case 'registros':
        tela = <RegistrosTela nav={nav} />;
        break;
      default:
        tela = <InicioTela nav={nav} />;
    }
  }

  return (
    <SafeAreaProvider>
      <MotorFacialProvider>
        <View style={estilos.raiz}>{tela}</View>
      </MotorFacialProvider>
    </SafeAreaProvider>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: cores.nevoa100 },
});
