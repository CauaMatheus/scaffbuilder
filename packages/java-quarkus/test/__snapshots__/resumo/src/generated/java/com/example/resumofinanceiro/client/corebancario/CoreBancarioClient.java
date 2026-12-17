// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.client.corebancario;

import com.example.resumofinanceiro.dto.clients.corebancario.CoreBancarioTipoConta;
import com.example.resumofinanceiro.dto.clients.corebancario.LimitesDTO;
import com.example.resumofinanceiro.dto.clients.corebancario.ListaContasDTO;
import com.example.resumofinanceiro.dto.clients.corebancario.ListaLancamentosDTO;
import com.example.resumofinanceiro.dto.clients.corebancario.SaldosDTO;
import io.quarkus.oidc.client.filter.OidcClientFilter;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import java.io.InputStream;
import java.time.LocalDate;
import org.eclipse.microprofile.rest.client.annotation.RegisterProvider;
import org.eclipse.microprofile.rest.client.inject.RegisterRestClient;

/**
 * Client de Core Bancário - API interna fictícia. Endereço, timeout e autenticação ficam na configuração com a chave
 * {@code core-bancario} (D43).
 */
@RegisterRestClient(configKey = "core-bancario")
@RegisterProvider(CoreBancarioErrors.class)
@OidcClientFilter("core-bancario")
public interface CoreBancarioClient {

    /**
     * Contas cobertas por um consentimento
     */
    @GET
    @Path("/consentimentos/{consentimentoId}/contas")
    @Produces(MediaType.APPLICATION_JSON)
    ListaContasDTO listarContas(@PathParam("consentimentoId") String consentimentoId, @QueryParam("tipo") CoreBancarioTipoConta tipo);

    @GET
    @Path("/contas/{contaId}/saldos")
    @Produces(MediaType.APPLICATION_JSON)
    SaldosDTO consultarSaldos(@PathParam("contaId") String contaId);

    /**
     * Limite de cheque especial (só contas correntes)
     */
    @GET
    @Path("/contas/{contaId}/limites")
    @Produces(MediaType.APPLICATION_JSON)
    LimitesDTO consultarLimites(@PathParam("contaId") String contaId);

    @GET
    @Path("/contas/{contaId}/lancamentos")
    @Produces(MediaType.APPLICATION_JSON)
    ListaLancamentosDTO listarLancamentos(
            @PathParam("contaId") String contaId,
            @QueryParam("de") LocalDate de,
            @QueryParam("ate") LocalDate ate,
            @QueryParam("pagina") Integer pagina,
            @QueryParam("tamanho") Integer tamanho);

    /** listarLancamentos com o corpo em stream, para a resposta com streaming (D30). */
    @GET
    @Path("/contas/{contaId}/lancamentos")
    @Produces(MediaType.APPLICATION_JSON)
    InputStream listarLancamentosStream(
            @PathParam("contaId") String contaId,
            @QueryParam("de") LocalDate de,
            @QueryParam("ate") LocalDate ate,
            @QueryParam("pagina") Integer pagina,
            @QueryParam("tamanho") Integer tamanho);
}
