 # Por que os carregadores têm dificuldade de "conversar" com o CSMS antigo?

Explicação simples, sem termos técnicos.
Data: 2026-11-15

---

## Em uma frase

O problema não está na internet nem na energia: está no **"aperto de mão" inicial** entre o carregador e o sistema antigo — o momento em que eles combinam como vão conversar.

---

## Primeiro, o que são essas "duas coisas"

- **CSMS antigo** = o sistema que está em uso hoje. É ele que precisa ser consertado.
- **CSMS novo** = um sistema novo, que já funciona bem. Ele serve só de **modelo de comparação**. Não foi tocado e não deve ser mexido.

Pense no CSMS como uma **central de atendimento por telefone**: o carregador "liga" para ela para avisar que está ligado, mandar notícias e receber ordens.

---

## O que dá errado (a explicação do dia a dia)

Imagine uma portaria com um porteiro:

1. O carregador se apresenta: **"Oi, sou o OCPP 1.6J"**.
2. O porteiro do sistema antigo só reconhece o nome escrito **exatamente** de um jeito.
3. Se o carregador escreve o nome com **letra maiúscula ou minúscula diferente** (por exemplo "Ocpp 1.6", "OCPP 1.6J", "SOcpp 1.6"), o porteiro **não confirma o nome de volta**.
4. Alguns carregadores são exigentes: se o porteiro não repete o nome, eles **desligam na hora** e tentam de novo depois.

Ou seja: o carregador chega, é atendido, mas o sistema não diz o nome dele de volta. Alguns carregadores aceitam, outros vão embora.

**Em termos simples:** é como um porteiro que só entende "joão" escrito minúsculo, e ignora "João" ou "JOÃO".

Isso acontece porque o sistema antigo compara as palavras **diferenciando maiúsculas e minúsculas**, quando deveria **ignorar essa diferença**. O sistema novo já faz certo: ele ignora a diferença de letra e sempre confirma o nome.

---

## O que EU TESTEI (e o que apareceu de verdade)

Fiz um teste local, simulando a ligação de vários carregadores com nomes escritos de formas diferentes. Resultado real:

| Nome enviado pelo carregador | O sistema antigo confirmou de volta? |
|---|---|
| ocpp1.6 | Sim, corretamente |
| OCPP1.6J | Sim, corretamente |
| **ocpp1.6J** | **Não** (ficou em silêncio) |
| **Ocpp1.6** | **Não** (ficou em silêncio) |
| **SOcpp1.6** | **Não** (ficou em silêncio) |
| **OCPp1.6j** | **Não** (ficou em silêncio) |

Repare: **dependendo de como o nome é escrito, o sistema se comporta diferente**. Isso é o defeito, e ele está **comprovado**.

---

## O que está funcionando bem

- **Internet, endereço e segurança da conexão:** tudo certo. A central responde, as portas estão abertas, o certificado é válido.
- **Depois que a conversa começa:** as mensagens de "estou vivo" (batimentos cardíacos do carregador) são respondidas corretamente. O problema é só no **começo**, no aperto de mão.

---

## O que ainda NÃO sabemos

Aqui é importante ser honesto:

1. **Nenhum registro de um carregador de verdade** foi encontrado. Ou seja, ainda não temos a "prova" de qual nome exatamente o equipamento físico envia. Só temos testes simulados.
2. Por isso **não sabemos ainda** se o problema atinge um carregador, um modelo ou a frota inteira.
3. **Não sabemos** se o carregador está configurado certo (endereço, identificação, etc.).

Enquanto isso não for medido, a resposta honesta é: **ainda não dá para concluir** nesses pontos.

---

## Quem conserta e onde

- **Onde:** dentro do **CSMS antigo** (o que está em uso). O sistema novo não é alterado em nenhuma situação.
- **Quem:** o **programador do sistema (backend)**.
- **O que ele vai fazer:** ensinar o sistema antigo a **ignorar diferença de maiúscula/minúscula**, igual ao sistema novo já faz.
- **Ajudas extras:** melhorar os registros (logs) para conseguirmos "ver" o que os carregadores mandam, e criar um teste para garantir que isso não volte a acontecer.

---

## Próximo passo para fechar a dúvida

Pegar um carregador **de verdade** e registrar exatamente qual nome ele envia:
- Ligar no **sistema antigo** e anotar o que acontece;
- Ligar o **mesmo carregador** no **sistema novo** e anotar o que acontece.

Se no novo ele funciona e no antigo não, temos a prova final de que o conserto é aquele. **Nada foi alterado em nenhum dos dois sistemas** — isto aqui é só diagnóstico.

---

## Resumo para guardar

- **Problema:** o sistema antigo só reconhece o nome do carregador se estiver escrito de um jeito exato.
- **Consequência:** alguns carregadores não completam a conversa e "caem".
- **Prova:** teste local mostrou que muda o resultado conforme a forma de escrever o nome.
- **Conserto:** apenas no sistema antigo, ajustando essa comparação.
- **Pendência:** falta o registro de um carregador de verdade para confirmar 100%.
