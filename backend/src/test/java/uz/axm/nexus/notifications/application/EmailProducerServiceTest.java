package uz.axm.nexus.notifications.application;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.amqp.AmqpException;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EmailProducerServiceTest {

    @Mock
    private RabbitTemplate rabbitTemplate;

    @InjectMocks
    private EmailProducerService service;

    private final EmailVerificationEvent event = EmailVerificationEvent.builder()
            .recipientEmail("talaba@axm.uz")
            .build();

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(service, "mailEnabled", true);
        ReflectionTestUtils.setField(service, "emailExchange", "ex");
        ReflectionTestUtils.setField(service, "emailVerificationRoutingKey", "rk");
    }

    @Test
    @DisplayName("Xabar to'g'ri exchange va routing key ga yuboriladi")
    void sendsToConfiguredExchange() {
        service.sendVerificationEmail(event);
        verify(rabbitTemplate).convertAndSend("ex", "rk", event);
    }

    @Test
    @DisplayName("app.mail.enabled=false bo'lsa RabbitMQ ga hech narsa yuborilmaydi")
    void disabledMailSkipsBroker() {
        ReflectionTestUtils.setField(service, "mailEnabled", false);
        service.sendVerificationEmail(event);
        verifyNoInteractions(rabbitTemplate);
    }

    @Test
    @DisplayName("Broker xatosi chaqiruvchiga (ro'yxatdan o'tish oqimiga) tarqalmaydi")
    void brokerFailureIsSwallowed() {
        doThrow(new AmqpException("down")).when(rabbitTemplate).convertAndSend(anyString(), anyString(), any(Object.class));
        assertThatCode(() -> service.sendVerificationEmail(event)).doesNotThrowAnyException();
    }
}
