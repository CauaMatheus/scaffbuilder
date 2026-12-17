// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.accounts.client.corebancario;

import com.example.accounts.dto.clients.corebancario.ListaContasDTO;
import com.example.accounts.dto.clients.corebancario.SaldosDTO;
import com.example.accounts.dto.clients.corebancario.TipoConta;
import io.quarkus.oidc.client.filter.OidcClientFilter;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import java.io.InputStream;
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
    ListaContasDTO listarContas(@PathParam("consentimentoId") String consentimentoId, @QueryParam("tipo") TipoConta tipo);

    /** listarContas com o corpo em stream, para a resposta com streaming (D30). */
    @GET
    @Path("/consentimentos/{consentimentoId}/contas")
    @Produces(MediaType.APPLICATION_JSON)
    InputStream listarContasStream(@PathParam("consentimentoId") String consentimentoId, @QueryParam("tipo") TipoConta tipo);

    @GET
    @Path("/contas/{contaId}/saldos")
    @Produces(MediaType.APPLICATION_JSON)
    SaldosDTO consultarSaldos(@PathParam("contaId") String contaId);
}
