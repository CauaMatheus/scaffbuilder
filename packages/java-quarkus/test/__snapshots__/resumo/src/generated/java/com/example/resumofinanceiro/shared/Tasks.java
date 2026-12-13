// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.shared;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletionService;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorCompletionService;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.eclipse.microprofile.context.ThreadContext;

/**
 * Tarefas em virtual threads que terminam juntas: {@link #join()} espera todas e, na primeira
 * falha, cancela as outras e relança o erro (D16). O contexto da requisição (CDI, segurança)
 * vai junto para cada tarefa.
 */
public final class Tasks implements AutoCloseable {

    private final ThreadContext threadContext;
    private final ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor();
    private final CompletionService<Object> completion = new ExecutorCompletionService<>(executor);
    private final List<Future<?>> futures = new ArrayList<>();
    private volatile boolean failed;

    Tasks(ThreadContext threadContext) {
        this.threadContext = threadContext;
    }

    @SuppressWarnings("unchecked")
    public <T> Future<T> fork(Callable<T> task) {
        Callable<T> contextual = threadContext.contextualCallable(task);
        Future<Object> future = completion.submit(() -> {
            try {
                return contextual.call();
            } catch (Exception | Error e) {
                failed = true;
                throw e;
            }
        });
        futures.add(future);
        return (Future<T>) future;
    }

    /** Alguma tarefa já falhou. */
    public boolean failed() {
        return failed;
    }

    public void join() {
        for (int i = 0; i < futures.size(); i++) {
            try {
                completion.take().get();
            } catch (ExecutionException e) {
                cancelAll();
                throw unchecked(e.getCause());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                cancelAll();
                throw new IllegalStateException("Interrompido esperando as chamadas em paralelo", e);
            }
        }
    }

    private void cancelAll() {
        for (Future<?> future : futures) {
            future.cancel(true);
        }
    }

    private static RuntimeException unchecked(Throwable error) {
        if (error instanceof RuntimeException runtime) {
            return runtime;
        }
        if (error instanceof Error fatal) {
            throw fatal;
        }
        return new IllegalStateException(error);
    }

    @Override
    public void close() {
        executor.shutdownNow();
    }
}
