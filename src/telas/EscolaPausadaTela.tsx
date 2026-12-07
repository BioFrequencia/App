import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { MENSAGEM_ESCOLA_PAUSADA, type BloqueioDaEscola } from '../assinaturaRegras';
import { Aviso, Botao, Cartao, Conteudo, Icone, Simbolo, Tela } from '../ui/componentes';
import { cores, espaco, fontes, raio } from '../ui/tema';

interface Props {
  bloqueio: BloqueioDaEscola;
  nomeEscola: string;
  /** Confere de novo na API; devolve o aviso para a tela quando continua pausado. */
  aoTentarDeNovo: () => Promise<string | null>;
  aoSair: () => void;
}

/**
 * A escola está sem plano pago: o tablet para de identificar e registrar
 * até a gestão regularizar no site. A sessão continua guardada, então,
 * paga a mensalidade, "Tentar de novo" volta direto para o início.
 */
export default function EscolaPausadaTela({ bloqueio, nomeEscola, aoTentarDeNovo, aoSair }: Props) {
  const [conferindo, setConferindo] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  async function tentarDeNovo() {
    setConferindo(true);
    setAviso(null);
    try {
      setAviso(await aoTentarDeNovo());
    } finally {
      setConferindo(false);
    }
  }

  function confirmarSaida() {
    Alert.alert('Sair da conta', 'Para usar o tablet de novo, alguém da coordenação vai precisar entrar com a senha.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: aoSair },
    ]);
  }

  return (
    <Tela>
      <ScrollView contentContainerStyle={estilos.rolagem}>
        <Conteudo style={estilos.conteudo}>
          <View style={estilos.marca}>
            <Simbolo tamanho={22} />
            <Text style={estilos.marcaNome}>BioFrequência</Text>
          </View>
          <Cartao style={estilos.cartao}>
            <View style={estilos.icone}>
              <Icone nome="pause-circle" tamanho={40} cor={cores.indigo600} />
            </View>
            <Text style={estilos.titulo} accessibilityRole="header">BioFrequência pausado</Text>
            <Text style={estilos.escola}>{nomeEscola}</Text>
            <Text style={estilos.mensagem}>{MENSAGEM_ESCOLA_PAUSADA}</Text>
            {bloqueio.detalhe ? <Text style={estilos.detalhe}>{bloqueio.detalhe}</Text> : null}
            {aviso ? <Aviso tipo="erro" style={estilos.aviso}>{aviso}</Aviso> : null}
            <View style={estilos.botoes}>
              <Botao titulo="Tentar de novo" icone="refresh-cw" grande carregando={conferindo} aoPressionar={() => void tentarDeNovo()} />
              <Botao titulo="Sair da conta" icone="log-out" variante="secundario" desabilitado={conferindo} aoPressionar={confirmarSaida} />
            </View>
          </Cartao>
        </Conteudo>
      </ScrollView>
    </Tela>
  );
}

const estilos = StyleSheet.create({
  rolagem: { flexGrow: 1, justifyContent: 'center', paddingVertical: espaco.xl },
  conteudo: { maxWidth: 560, gap: espaco.lg },
  marca: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco.sm },
  marcaNome: { fontFamily: fontes.titulo, fontSize: 18, color: cores.tinta900 },
  cartao: { alignItems: 'center', gap: espaco.md, padding: espaco.xl },
  icone: {
    width: 72, height: 72, borderRadius: raio.grande, alignItems: 'center', justifyContent: 'center',
    backgroundColor: cores.indigo50,
  },
  titulo: { fontFamily: fontes.titulo, fontSize: 24, color: cores.tinta900, textAlign: 'center' },
  escola: { fontFamily: fontes.textoSemi, fontSize: 14, color: cores.tinta500, textAlign: 'center' },
  mensagem: { fontFamily: fontes.textoMedio, fontSize: 17, lineHeight: 25, color: cores.tinta900, textAlign: 'center' },
  detalhe: { fontFamily: fontes.texto, fontSize: 14, lineHeight: 21, color: cores.tinta500, textAlign: 'center' },
  aviso: { alignSelf: 'stretch' },
  botoes: { alignSelf: 'stretch', gap: espaco.sm, marginTop: espaco.sm },
});
